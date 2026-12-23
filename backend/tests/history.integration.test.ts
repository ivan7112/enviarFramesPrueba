import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config.js";
import { DetectionModel } from "../src/models/Detection.js";
import { StreamChunkModel } from "../src/models/StreamChunk.js";
import { VideoModel } from "../src/models/Video.js";
import {
  clearTestDatabase,
  closeTrackedClients,
  connectTestDatabase,
  disconnectTestDatabase,
  expectSaved,
  fetchJson,
  makeJpeg,
  makeWebM,
  openWs,
  startTestServer,
  type TestServer,
} from "./helpers.js";

describe("retención del historial", () => {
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

  it("devuelve 204 en los tres GET cuando las colecciones están vacías", async () => {
    for (const path of [
      "/api/video/latest",
      "/api/stream/latest",
      "/api/detections/latest",
    ]) {
      const response = await fetch(`${server.baseUrl}${path}`);
      expect(response.status).toBe(204);
    }
  });

  it("conserva solo los 20 elementos más recientes de cada modo", async () => {
    const total = DEFAULT_CONFIG.maxHistory + 1;
    const newestIndex = total - 1;

    const videoIds: string[] = [];
    for (let index = 0; index < total; index += 1) {
      const client = await openWs(`${server.wsUrl}/ws/video`);
      client.sendBinary(makeWebM(`video-${index}`));
      const ack = await expectSaved(client);
      videoIds.push(ack.id);
      await client.close();
    }

    expect(await VideoModel.countDocuments().exec()).toBe(DEFAULT_CONFIG.maxHistory);
    expect(await VideoModel.findById(videoIds[0]!).exec()).toBeNull();
    expect(await VideoModel.findById(videoIds[1]!).exec()).not.toBeNull();

    const latestVideo = await fetchJson(`${server.baseUrl}/api/video/latest`);
    expect(latestVideo.body?.id).toBe(videoIds[newestIndex]);
    expect(latestVideo.body?.dataBase64).toBe(
      makeWebM(`video-${newestIndex}`).toString("base64"),
    );

    const streamClient = await openWs(`${server.wsUrl}/ws/stream`);
    const streamIds: string[] = [];
    for (let index = 0; index < total; index += 1) {
      streamClient.sendBinary(makeWebM(`trozo-${index}`));
      const ack = await expectSaved(streamClient);
      streamIds.push(ack.id);
    }

    expect(await StreamChunkModel.countDocuments().exec()).toBe(
      DEFAULT_CONFIG.maxHistory,
    );
    expect(await StreamChunkModel.findById(streamIds[0]!).exec()).toBeNull();
    expect(await StreamChunkModel.findById(streamIds[1]!).exec()).not.toBeNull();

    const latestChunk = await fetchJson(`${server.baseUrl}/api/stream/latest`);
    expect(latestChunk.body?.id).toBe(streamIds[newestIndex]);
    expect(latestChunk.body?.dataBase64).toBe(
      makeWebM(`trozo-${newestIndex}`).toString("base64"),
    );

    const detectionClient = await openWs(`${server.wsUrl}/ws/detections`);
    const detectionIds: string[] = [];
    for (let index = 0; index < total; index += 1) {
      detectionClient.sendJson({ index });
      detectionClient.sendBinary(makeJpeg(`fotograma-${index}`));
      const ack = await expectSaved(detectionClient);
      detectionIds.push(ack.id);
    }

    expect(await DetectionModel.countDocuments().exec()).toBe(
      DEFAULT_CONFIG.maxHistory,
    );
    expect(await DetectionModel.findById(detectionIds[0]!).exec()).toBeNull();
    expect(await DetectionModel.findById(detectionIds[1]!).exec()).not.toBeNull();

    const latestDetection = await fetchJson(`${server.baseUrl}/api/detections/latest`);
    expect(latestDetection.body?.id).toBe(detectionIds[newestIndex]);
    expect(latestDetection.body?.detection).toEqual({ index: newestIndex });
  });
});
