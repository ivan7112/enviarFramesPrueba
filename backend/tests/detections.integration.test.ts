import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config.js";
import { DetectionModel } from "../src/models/Detection.js";
import {
  clearTestDatabase,
  closeTrackedClients,
  connectTestDatabase,
  disconnectTestDatabase,
  expectError,
  expectSaved,
  fetchJson,
  makeJpeg,
  openWs,
  startTestServer,
  type TestServer,
} from "./helpers.js";

describe("modo 3: detección con fotograma", () => {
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

  it("devuelve 204 en el GET si todavía no hay detecciones", async () => {
    const response = await fetch(`${server.baseUrl}/api/detections/latest`);
    expect(response.status).toBe(204);
  });

  it("guarda una detección con su fotograma y la devuelve en el GET", async () => {
    const client = await openWs(`${server.wsUrl}/ws/detections`);
    const detection = {
      label: "persona",
      confidence: 0.93,
      extra: {},
      tags: ["entrada", "noche"],
      meta: { camera: "webcam-1" },
    };
    const frame = makeJpeg("fotograma-1");

    client.sendJson(detection);
    client.sendBinary(frame);

    const ack = await expectSaved(client);
    expect(Number.isNaN(Date.parse(ack.receivedAt))).toBe(false);

    const latest = await fetchJson(`${server.baseUrl}/api/detections/latest`);
    expect(latest.status).toBe(200);
    expect(latest.body).toEqual({
      id: ack.id,
      receivedAt: ack.receivedAt,
      detection,
      frame: {
        mimeType: "image/jpeg",
        sizeBytes: frame.byteLength,
        dataBase64: frame.toString("base64"),
      },
    });

    const stored = await DetectionModel.findById(ack.id).exec();
    expect(stored).not.toBeNull();
    expect(stored?.data).toEqual(detection);
    expect(stored?.frameData.equals(frame)).toBe(true);
    expect(stored?.frameSizeBytes).toBe(frame.byteLength);
  });

  it("acepta varias parejas consecutivas por la misma conexión", async () => {
    const client = await openWs(`${server.wsUrl}/ws/detections`);

    client.sendJson({ label: "primera", confidence: 0.5 });
    client.sendBinary(makeJpeg("fotograma-1"));
    const firstAck = await expectSaved(client);

    client.sendJson({ label: "segunda", confidence: 0.9 });
    client.sendBinary(makeJpeg("fotograma-2"));
    const secondAck = await expectSaved(client);

    expect(firstAck.id).not.toBe(secondAck.id);
    expect(await DetectionModel.countDocuments().exec()).toBe(2);

    const latest = await fetchJson(`${server.baseUrl}/api/detections/latest`);
    expect(latest.body?.id).toBe(secondAck.id);
    expect(latest.body?.detection).toEqual({ label: "segunda", confidence: 0.9 });
    expect(latest.body?.frame).toEqual({
      mimeType: "image/jpeg",
      sizeBytes: makeJpeg("fotograma-2").byteLength,
      dataBase64: makeJpeg("fotograma-2").toString("base64"),
    });
  });

  it("rechaza JSON inválidos o demasiado grandes y permite continuar después", async () => {
    const client = await openWs(`${server.wsUrl}/ws/detections`);

    client.sendText("esto no es json");
    await expectError(client, "INVALID_DETECTION_JSON");

    client.sendJson(["no", "es", "un", "objeto"]);
    await expectError(client, "INVALID_DETECTION_JSON");

    client.sendJson(null);
    await expectError(client, "INVALID_DETECTION_JSON");

    client.sendJson({ payload: "x".repeat(DEFAULT_CONFIG.maxDetectionJsonBytes) });
    await expectError(client, "INVALID_DETECTION_JSON");

    expect(await DetectionModel.countDocuments().exec()).toBe(0);

    client.sendJson({ label: "válida" });
    client.sendBinary(makeJpeg("fotograma-valido"));
    const ack = await expectSaved(client);
    expect(ack.id).toEqual(expect.any(String));
    expect(await DetectionModel.countDocuments().exec()).toBe(1);
  });

  it("rechaza un fotograma sin JSON previo o con un JPEG inválido", async () => {
    const client = await openWs(`${server.wsUrl}/ws/detections`);

    client.sendBinary(makeJpeg("sin-json"));
    await expectError(client, "UNEXPECTED_MESSAGE");
    expect(await DetectionModel.countDocuments().exec()).toBe(0);

    client.sendJson({ label: "con-jpeg-invalido" });
    client.sendBinary(Buffer.from("esto-no-es-jpeg"));
    await expectError(client, "INVALID_FRAME");

    client.sendBinary(makeJpeg("jpeg-tras-error"));
    await expectError(client, "UNEXPECTED_MESSAGE");
    expect(await DetectionModel.countDocuments().exec()).toBe(0);
  });

  it("descarta la pareja pendiente si llega otro JSON antes del fotograma", async () => {
    const client = await openWs(`${server.wsUrl}/ws/detections`);

    client.sendJson({ label: "pendiente" });
    client.sendJson({ label: "interrumpe" });
    await expectError(client, "UNEXPECTED_MESSAGE");

    client.sendBinary(makeJpeg("fotograma-huerfano"));
    await expectError(client, "UNEXPECTED_MESSAGE");
    expect(await DetectionModel.countDocuments().exec()).toBe(0);

    client.sendJson({ label: "pareja-correcta" });
    client.sendBinary(makeJpeg("fotograma-correcto"));
    const ack = await expectSaved(client);
    expect(ack.id).toEqual(expect.any(String));
    expect(await DetectionModel.countDocuments().exec()).toBe(1);
  });
});
