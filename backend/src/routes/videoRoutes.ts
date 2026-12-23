import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config.js";
import { VideoModel } from "../models/Video.js";
import { findLatest, saveWithRetention } from "../services/historyService.js";
import {
  VIDEO_MIME,
  createTaskQueue,
  isWebM,
  sendAck,
  sendError,
  toBuffer,
} from "../ws/protocol.js";

interface VideoRoutesOptions {
  config: AppConfig;
}

export async function videoRoutes(
  app: FastifyInstance,
  options: VideoRoutesOptions,
): Promise<void> {
  const { config } = options;

  app.get("/ws/video", { websocket: true }, (socket, request) => {
    let hasSavedVideo = false;

    const enqueue = createTaskQueue((error) => {
      request.log.error({ err: error }, "Error al guardar el vídeo");
      sendError(socket, "STORAGE_ERROR", "No se pudo guardar el vídeo.");
    });

    socket.on("message", (raw, isBinary) => {
      enqueue(async () => {
        if (hasSavedVideo) {
          sendError(
            socket,
            "VIDEO_ALREADY_RECEIVED",
            "Esta conexión ya ha recibido su vídeo.",
          );
          return;
        }

        if (!isBinary) {
          sendError(
            socket,
            "UNEXPECTED_MESSAGE",
            "El modo vídeo solo acepta un mensaje binario WebM.",
          );
          return;
        }

        const data = toBuffer(raw);
        if (!isWebM(data)) {
          sendError(
            socket,
            "INVALID_VIDEO",
            "El vídeo debe ser WebM y no estar vacío.",
          );
          return;
        }

        const saved = await saveWithRetention(
          VideoModel,
          {
            mimeType: VIDEO_MIME,
            data,
            sizeBytes: data.byteLength,
          },
          config.maxHistory,
        );

        hasSavedVideo = true;
        sendAck(socket, saved);
      });
    });
  });

  app.get("/api/video/latest", async (_request, reply) => {
    const latest = await findLatest(VideoModel);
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
