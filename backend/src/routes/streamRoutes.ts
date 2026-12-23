import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config.js";
import { StreamChunkModel } from "../models/StreamChunk.js";
import { findLatest, saveWithRetention } from "../services/historyService.js";
import {
  VIDEO_MIME,
  createTaskQueue,
  isWebM,
  parseJsonObject,
  sendAck,
  sendEnded,
  sendError,
  toBuffer,
} from "../ws/protocol.js";

interface StreamRoutesOptions {
  config: AppConfig;
}

export async function streamRoutes(
  app: FastifyInstance,
  options: StreamRoutesOptions,
): Promise<void> {
  const { config } = options;

  app.get("/ws/stream", { websocket: true }, (socket, request) => {
    let ended = false;
    let receivedChunks = 0;

    const enqueue = createTaskQueue((error) => {
      request.log.error({ err: error }, "Error al guardar el trozo del stream");
      sendError(socket, "STORAGE_ERROR", "No se pudo guardar el trozo del stream.");
    });

    socket.on("message", (raw, isBinary) => {
      enqueue(async () => {
        if (ended) {
          sendError(socket, "STREAM_ENDED", "La emisión ya ha finalizado.");
          return;
        }

        const payload = toBuffer(raw);

        if (!isBinary) {
          const message = parseJsonObject(payload);
          if (message === null || message.type !== "end") {
            sendError(
              socket,
              "UNEXPECTED_MESSAGE",
              'El único mensaje de texto permitido es {"type":"end"}.',
            );
            return;
          }

          ended = true;
          sendEnded(socket);
          return;
        }

        const isFirstChunk = receivedChunks === 0;
        const isValidChunk = isFirstChunk ? isWebM(payload) : payload.byteLength > 0;
        if (!isValidChunk) {
          sendError(
            socket,
            "INVALID_VIDEO",
            isFirstChunk
              ? "El primer trozo debe ser un vídeo WebM válido."
              : "El trozo no puede estar vacío.",
          );
          return;
        }

        const saved = await saveWithRetention(
          StreamChunkModel,
          {
            mimeType: VIDEO_MIME,
            data: payload,
            sizeBytes: payload.byteLength,
          },
          config.maxHistory,
        );

        receivedChunks += 1;
        sendAck(socket, saved);
      });
    });
  });

  app.get("/api/stream/latest", async (_request, reply) => {
    const latest = await findLatest(StreamChunkModel);
    if (latest === null) {
      return reply.code(204).send();
    }

    return reply.send({
      id: latest._id.toString(),
      mimeType: latest.mimeType,
      sizeBytes: latest.sizeBytes,
      receivedAt: latest.receivedAt.toISOString(),
      dataBase64: latest.data.toString("base64"),
    });
  });
}
