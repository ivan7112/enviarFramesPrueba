import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { StreamChunkModel } from "../src/models/StreamChunk.js";
import {
  clearTestDatabase,
  closeTrackedClients,
  connectTestDatabase,
  disconnectTestDatabase,
  expectError,
  expectSaved,
  fetchJson,
  makeWebM,
  openWs,
  startTestServer,
  type TestServer,
} from "./helpers.js";

describe("modo 2: stream por trozos", () => {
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

  it("devuelve 204 en el GET si todavía no hay trozos", async () => {
    const response = await fetch(`${server.baseUrl}/api/stream/latest`);
    expect(response.status).toBe(204);
  });

  it("guarda los trozos en orden, devuelve el último y confirma el fin", async () => {
    const client = await openWs(`${server.wsUrl}/ws/stream`);
    const firstChunk = makeWebM("trozo-1");
    const secondChunk = Buffer.from("trozo-2-sin-cabecera-webm");
    const thirdChunk = Buffer.from("trozo-3-sin-cabecera-webm");

    client.sendBinary(firstChunk);
    client.sendBinary(secondChunk);
    client.sendBinary(thirdChunk);

    const firstAck = await expectSaved(client);
    const secondAck = await expectSaved(client);
    const thirdAck = await expectSaved(client);

    expect(firstAck.id).not.toBe(secondAck.id);
    expect(secondAck.id).not.toBe(thirdAck.id);
    expect(await StreamChunkModel.countDocuments().exec()).toBe(3);

    const latest = await fetchJson(`${server.baseUrl}/api/stream/latest`);
    expect(latest.status).toBe(200);
    expect(latest.body).toEqual({
      id: thirdAck.id,
      mimeType: "video/webm",
      sizeBytes: thirdChunk.byteLength,
      receivedAt: thirdAck.receivedAt,
      dataBase64: thirdChunk.toString("base64"),
    });

    const storedThird = await StreamChunkModel.findById(thirdAck.id).exec();
    expect(storedThird?.data.equals(thirdChunk)).toBe(true);

    client.sendJson({ type: "end" });
    expect(await client.nextJson()).toEqual({ type: "ended" });

    client.sendBinary(Buffer.from("trozo-tardio"));
    await expectError(client, "STREAM_ENDED");
    expect(await StreamChunkModel.countDocuments().exec()).toBe(3);
  });

  it("rechaza el primer trozo si no es WebM y permite reintentar", async () => {
    const client = await openWs(`${server.wsUrl}/ws/stream`);

    client.sendBinary(Buffer.from("primer-trozo-invalido"));
    await expectError(client, "INVALID_VIDEO");
    expect(await StreamChunkModel.countDocuments().exec()).toBe(0);

    const firstChunk = makeWebM("primer-trozo-valido");
    client.sendBinary(firstChunk);
    const ack = await expectSaved(client);

    const latest = await fetchJson(`${server.baseUrl}/api/stream/latest`);
    expect(latest.body?.id).toBe(ack.id);
    expect(latest.body?.dataBase64).toBe(firstChunk.toString("base64"));
  });

  it("rechaza textos no válidos sin finalizar la emisión", async () => {
    const client = await openWs(`${server.wsUrl}/ws/stream`);

    client.sendJson({ type: "stop" });
    await expectError(client, "UNEXPECTED_MESSAGE");

    client.sendText("{no-es-json");
    await expectError(client, "UNEXPECTED_MESSAGE");
    expect(await StreamChunkModel.countDocuments().exec()).toBe(0);

    client.sendBinary(makeWebM("trozo-tras-error"));
    const ack = await expectSaved(client);
    expect(ack.id).toEqual(expect.any(String));
    expect(await StreamChunkModel.countDocuments().exec()).toBe(1);
  });

  it("confirma el fin aunque no se hayan enviado trozos y bloquea mensajes posteriores", async () => {
    const client = await openWs(`${server.wsUrl}/ws/stream`);

    client.sendJson({ type: "end" });
    expect(await client.nextJson()).toEqual({ type: "ended" });

    client.sendJson({ type: "end" });
    await expectError(client, "STREAM_ENDED");
    expect(await StreamChunkModel.countDocuments().exec()).toBe(0);
  });
});
