import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config.js";
import { DetectionModel } from "../models/Detection.js";
import { findLatest, saveWithRetention } from "../services/historyService.js";
import {
  FRAME_MIME,
  createTaskQueue,
  isJpeg,
  parseJsonObject,
  sendAck,
  sendError,
  toBuffer,
} from "../ws/protocol.js";

interface DetectionRoutesOptions {
  config: AppConfig;
}

export async function detectionRoutes(
  app: FastifyInstance,
  options: DetectionRoutesOptions,
): Promise<void> {
  const { config } = options;

  app.get("/ws/detections", { websocket: true }, (socket, request) => {
    let pendingDetection: Record<string, unknown> | null = null;

    const enqueue = createTaskQueue((error) => {
      request.log.error({ err: error }, "Error al guardar la detección");
      sendError(socket, "STORAGE_ERROR", "No se pudo guardar la detección.");
    });

    socket.on("message", (raw, isBinary) => {
      enqueue(async () => {
        const payload = toBuffer(raw);

        if (isBinary) {
          if (pendingDetection === null) {
            sendError(
              socket,
              "UNEXPECTED_MESSAGE",
              "Primero debe enviarse el objeto JSON de detección.",
            );
            return;
          }

          const detection = pendingDetection;
          pendingDetection = null;

          if (!isJpeg(payload)) {
            sendError(
              socket,
              "INVALID_FRAME",
              "El fotograma debe ser un JPEG válido.",
            );
            return;
          }

          const saved = await saveWithRetention(
            DetectionModel,
            {
              data: detection,
              frameMimeType: FRAME_MIME,
              frameData: payload,
              frameSizeBytes: payload.byteLength,
            },
            config.maxHistory,
          );

          sendAck(socket, saved);
          return;
        }

        if (pendingDetection !== null) {
          pendingDetection = null;
          sendError(
            socket,
            "UNEXPECTED_MESSAGE",
            "Se esperaba el fotograma JPEG antes de enviar otro objeto de detección.",
          );
          return;
        }

        if (payload.byteLength > config.maxDetectionJsonBytes) {
          sendError(
            socket,
            "INVALID_DETECTION_JSON",
            `El objeto de detección supera el máximo de ${config.maxDetectionJsonBytes} bytes.`,
          );
          return;
        }

        const detection = parseJsonObject(payload);
        if (detection === null) {
          sendError(
            socket,
            "INVALID_DETECTION_JSON",
            "El mensaje debe ser un objeto JSON válido.",
          );
          return;
        }

        pendingDetection = detection;
      });
    });
  });

  app.get("/api/detections/latest", async (_request, reply) => {
    const latest = await findLatest(DetectionModel);
    if (latest === null) {
      return reply.code(204).send();
    }

    return reply.send({
      id: latest._id.toString(),
      receivedAt: latest.receivedAt.toISOString(),
      detection: latest.data,
      frame: {
        mimeType: latest.frameMimeType,
        sizeBytes: latest.frameSizeBytes,
        dataBase64: latest.frameData.toString("base64"),
      },
    });
  });
}
