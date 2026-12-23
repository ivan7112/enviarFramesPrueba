import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyInstance } from "fastify";
import type { AppConfig } from "./config.js";
import { detectionRoutes } from "./routes/detectionRoutes.js";
import { streamRoutes } from "./routes/streamRoutes.js";
import { videoRoutes } from "./routes/videoRoutes.js";

export interface BuildAppOptions {
  config: AppConfig;
  logger?: boolean;
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { config, logger = true } = options;
  const app = Fastify({ logger });

  await app.register(cors, { origin: "*" });
  await app.register(websocket, {
    options: { maxPayload: config.maxPayloadBytes },
  });

  await app.register(videoRoutes, { config });
  await app.register(streamRoutes, { config });
  await app.register(detectionRoutes, { config });

  return app;
}
