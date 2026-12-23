import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { VideoModel } from "../src/models/Video.js";
import {
  clearTestDatabase,
  closeTrackedClients,
  connectTestDatabase,
  disconnectTestDatabase,
  expectError,
  expectSaved,
  makeWebM,
  openWs,
  startTestServer,
  type TestServer,
} from "./helpers.js";

describe("modo 1: vídeo completo", () => {
  let server: TestServer;

  beforeAll(async () => {
    await connectTestDatabase();
    server = await startTestServer();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterEach(async () => {
    await closeTrackedClients();
  });

  afterAll(async () => {
    await clearTestDatabase();
    await server.close();
    await disconnectTestDatabase();
  });

  it("devuelve 204 en el GET si todavía no hay vídeos", async () => {
    const response = await fetch(`${server.baseUrl}/api/video/latest`);
    expect(response.status).toBe(204);
  });

  it("guarda un vídeo WebM, envía el acuse y lo devuelve en el GET", async () => {
    const payload = makeWebM("video-completo");
    const client = await openWs(`${server.wsUrl}/ws/video`);

    client.sendBinary(payload);
    const ack = await expectSaved(client);
    expect(Number.isNaN(Date.parse(ack.receivedAt))).toBe(false);

    const response = await fetch(`${server.baseUrl}/api/video/latest`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");

    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({
      id: ack.id,
      mimeType: "video/webm",
      sizeBytes: payload.byteLength,
      receivedAt: ack.receivedAt,
      dataBase64: payload.toString("base64"),
    });

    const stored = await VideoModel.findById(ack.id).exec();
    expect(stored).not.toBeNull();
    expect(stored?.data.equals(payload)).toBe(true);
    expect(stored?.sizeBytes).toBe(payload.byteLength);
  });

  it("rechaza un binario que no es WebM y permite reintentar en la misma conexión", async () => {
    const client = await openWs(`${server.wsUrl}/ws/video`);

    client.sendBinary(Buffer.from("esto-no-es-webm"));
    await expectError(client, "INVALID_VIDEO");
    expect(await VideoModel.countDocuments().exec()).toBe(0);

    client.sendBinary(makeWebM("reintento"));
    const ack = await expectSaved(client);
    expect(ack.id).toEqual(expect.any(String));
    expect(await VideoModel.countDocuments().exec()).toBe(1);
  });

  it("no admite un segundo vídeo en la misma conexión", async () => {
    const client = await openWs(`${server.wsUrl}/ws/video`);

    const firstVideo = makeWebM("primero");
    client.sendBinary(firstVideo);
    const ack = await expectSaved(client);

    client.sendBinary(makeWebM("segundo"));
    await expectError(client, "VIDEO_ALREADY_RECEIVED");

    expect(await VideoModel.countDocuments().exec()).toBe(1);
    const stored = await VideoModel.findById(ack.id).exec();
    expect(stored?.data.equals(firstVideo)).toBe(true);
  });

  it("rechaza mensajes de texto en el modo 1", async () => {
    const client = await openWs(`${server.wsUrl}/ws/video`);

    client.sendJson({ type: "video", mimeType: "video/webm" });
    await expectError(client, "UNEXPECTED_MESSAGE");
    expect(await VideoModel.countDocuments().exec()).toBe(0);
  });

  it("cierra con código 1009 un vídeo que supera el tamaño máximo", async () => {
    const smallServer = await startTestServer({ maxPayloadBytes: 32 });

    try {
      const client = await openWs(`${smallServer.wsUrl}/ws/video`);
      client.sendBinary(makeWebM("x".repeat(64)));

      const closeInfo = await client.waitForClose();
      expect(closeInfo.code).toBe(1009);
    } finally {
      await smallServer.close();
    }

    expect(await VideoModel.countDocuments().exec()).toBe(0);
  });
});
