import { existsSync } from "node:fs";
import process from "node:process";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { connectDatabase, disconnectDatabase } from "./db.js";

async function start(): Promise<void> {
  if (existsSync(".env")) {
    process.loadEnvFile(".env");
  }

  const config = loadConfig();
  await connectDatabase(config.mongodbUri, config.mongodbDb);

  const app = await buildApp({ config });

  let isShuttingDown = false;
  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;
    app.log.info({ signal }, "Cerrando servidor");

    try {
      await app.close();
      await disconnectDatabase();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, "Error al cerrar el servidor");
      process.exit(1);
    }
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });

  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (error) {
    app.log.error({ err: error }, "No se pudo iniciar el servidor");
    await app.close();
    await disconnectDatabase();
    process.exitCode = 1;
  }
}

start().catch((error: unknown) => {
  console.error("No se pudo iniciar el backend:", error);
  process.exit(1);
});
