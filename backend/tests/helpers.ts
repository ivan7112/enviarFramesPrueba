import type { FastifyInstance } from "fastify";
import mongoose from "mongoose";
import { expect } from "vitest";
import { WebSocket } from "ws";
import { buildApp } from "../src/app.js";
import { DEFAULT_CONFIG, type AppConfig } from "../src/config.js";
import { DetectionModel } from "../src/models/Detection.js";
import { StreamChunkModel } from "../src/models/StreamChunk.js";
import { VideoModel } from "../src/models/Video.js";
import { toBuffer } from "../src/ws/protocol.js";

export const TEST_MONGODB_URI = "mongodb://127.0.0.1:27020";
export const TEST_MONGODB_DB = "frames_test";

export const WEBM_HEADER = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
export const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff]);

export function makeWebM(label: string): Buffer {
  return Buffer.concat([WEBM_HEADER, Buffer.from(label, "utf8")]);
}

export function makeJpeg(label: string): Buffer {
  return Buffer.concat([JPEG_HEADER, Buffer.from(label, "utf8")]);
}

export interface TestServer {
  app: FastifyInstance;
  baseUrl: string;
  wsUrl: string;
  close: () => Promise<void>;
}

export interface CloseInfo {
  code: number;
  reason: string;
}

interface ReceivedMessage {
  data: Buffer;
  isBinary: boolean;
}

interface MessageWaiter {
  resolve: (message: ReceivedMessage) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

interface CloseWaiter {
  resolve: (info: CloseInfo) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

export interface SavedAck {
  type: "saved";
  id: string;
  receivedAt: string;
}

export async function connectTestDatabase(): Promise<void> {
  await mongoose.connect(TEST_MONGODB_URI, {
    dbName: TEST_MONGODB_DB,
    serverSelectionTimeoutMS: 5000,
  });
}

export async function disconnectTestDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export async function clearTestDatabase(): Promise<void> {
  const db = mongoose.connection.db;
  if (db === undefined) {
    throw new Error("No hay conexión activa con MongoDB para limpiar los tests.");
  }

  if (db.databaseName !== TEST_MONGODB_DB) {
    throw new Error(
      `Los tests solo pueden limpiar la base ${TEST_MONGODB_DB}, no ${db.databaseName}.`,
    );
  }

  await Promise.all([
    VideoModel.deleteMany({}).exec(),
    StreamChunkModel.deleteMany({}).exec(),
    DetectionModel.deleteMany({}).exec(),
  ]);
}

export async function startTestServer(
  overrides: Partial<AppConfig> = {},
): Promise<TestServer> {
  const config: AppConfig = { ...DEFAULT_CONFIG, ...overrides };
  const app = await buildApp({ config, logger: false });
  const baseUrl = await app.listen({ host: "127.0.0.1", port: 0 });

  return {
    app,
    baseUrl,
    wsUrl: baseUrl.replace(/^http/, "ws"),
    close: async () => {
      await app.close();
    },
  };
}

export async function fetchJson(
  url: string,
): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const response = await fetch(url);
  if (response.status === 204) {
    return { status: 204, body: null };
  }

  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
  };
}

export class TestWsClient {
  private readonly socket: WebSocket;
  private readonly messages: ReceivedMessage[] = [];
  private readonly messageWaiters: MessageWaiter[] = [];
  private readonly closeWaiters: CloseWaiter[] = [];
  private closeInfo: CloseInfo | null = null;

  private constructor(socket: WebSocket) {
    this.socket = socket;

    socket.on("message", (data, isBinary) => {
      const message: ReceivedMessage = { data: toBuffer(data), isBinary };
      const waiter = this.messageWaiters.shift();
      if (waiter !== undefined) {
        clearTimeout(waiter.timer);
        waiter.resolve(message);
      } else {
        this.messages.push(message);
      }
    });

    socket.on("close", (code, reason) => {
      this.closeInfo = { code, reason: reason.toString() };
      for (const waiter of this.closeWaiters.splice(0)) {
        clearTimeout(waiter.timer);
        waiter.resolve(this.closeInfo);
      }

      for (const waiter of this.messageWaiters.splice(0)) {
        clearTimeout(waiter.timer);
        waiter.reject(
          new Error(`El WebSocket se cerró (${code}) antes de recibir un mensaje.`),
        );
      }
    });

    socket.on("error", () => {
      // Los errores de protocolo se reflejan en el evento close.
    });
  }

  static async connect(url: string): Promise<TestWsClient> {
    const socket = new WebSocket(url);

    await new Promise<void>((resolve, reject) => {
      const onOpen = (): void => {
        socket.off("error", onError);
        resolve();
      };
      const onError = (error: Error): void => {
        socket.off("open", onOpen);
        reject(error);
      };

      socket.once("open", onOpen);
      socket.once("error", onError);
    });

    return new TestWsClient(socket);
  }

  sendBinary(data: Buffer): void {
    this.socket.send(data, { binary: true });
  }

  sendJson(value: unknown): void {
    this.socket.send(JSON.stringify(value));
  }

  sendText(text: string): void {
    this.socket.send(text);
  }

  async nextMessage(timeoutMs = 2000): Promise<ReceivedMessage> {
    const queued = this.messages.shift();
    if (queued !== undefined) {
      return queued;
    }

    if (this.closeInfo !== null) {
      throw new Error(`El WebSocket ya está cerrado (${this.closeInfo.code}).`);
    }

    return new Promise<ReceivedMessage>((resolve, reject) => {
      const waiter: MessageWaiter = {
        resolve,
        reject,
        timer: setTimeout(() => {
          const index = this.messageWaiters.indexOf(waiter);
          if (index >= 0) {
            this.messageWaiters.splice(index, 1);
          }
          reject(new Error("Tiempo de espera agotado esperando un mensaje WebSocket."));
        }, timeoutMs),
      };

      this.messageWaiters.push(waiter);
    });
  }

  async nextJson(timeoutMs = 2000): Promise<Record<string, unknown>> {
    const message = await this.nextMessage(timeoutMs);
    if (message.isBinary) {
      throw new Error("Se esperaba un mensaje JSON y llegó uno binario.");
    }

    const parsed: unknown = JSON.parse(message.data.toString("utf8"));
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("El mensaje JSON recibido no es un objeto.");
    }

    return parsed as Record<string, unknown>;
  }

  waitForClose(timeoutMs = 2000): Promise<CloseInfo> {
    if (this.closeInfo !== null) {
      return Promise.resolve(this.closeInfo);
    }

    return new Promise<CloseInfo>((resolve, reject) => {
      const waiter: CloseWaiter = {
        resolve,
        reject,
        timer: setTimeout(() => {
          const index = this.closeWaiters.indexOf(waiter);
          if (index >= 0) {
            this.closeWaiters.splice(index, 1);
          }
          reject(new Error("Tiempo de espera agotado esperando el cierre del WebSocket."));
        }, timeoutMs),
      };

      this.closeWaiters.push(waiter);
    });
  }

  async close(): Promise<void> {
    if (this.closeInfo !== null || this.socket.readyState === WebSocket.CLOSED) {
      return;
    }

    if (this.socket.readyState === WebSocket.CONNECTING) {
      this.socket.terminate();
      return;
    }

    const closed = this.waitForClose().catch(() => undefined);
    this.socket.close(1000, "test cleanup");
    await closed;
  }
}

const trackedClients: TestWsClient[] = [];

export async function openWs(url: string): Promise<TestWsClient> {
  const client = await TestWsClient.connect(url);
  trackedClients.push(client);
  return client;
}

export async function closeTrackedClients(): Promise<void> {
  const clients = trackedClients.splice(0);
  await Promise.all(
    clients.map(async (client) => {
      try {
        await client.close();
      } catch {
        // La conexión ya podría estar cerrada por el servidor.
      }
    }),
  );
}

export async function expectSaved(client: TestWsClient): Promise<SavedAck> {
  const message = await client.nextJson();
  expect(message.type).toBe("saved");
  expect(message.id).toEqual(expect.any(String));
  expect(message.receivedAt).toEqual(expect.any(String));
  return message as unknown as SavedAck;
}

export async function expectError(
  client: TestWsClient,
  code: string,
): Promise<Record<string, unknown>> {
  const message = await client.nextJson();
  expect(message.type).toBe("error");
  expect(message.code).toBe(code);
  expect(message.message).toEqual(expect.any(String));
  return message;
}
