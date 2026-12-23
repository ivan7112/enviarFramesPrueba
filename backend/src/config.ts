export interface AppConfig {
  host: string;
  port: number;
  mongodbUri: string;
  mongodbDb: string;
  maxPayloadBytes: number;
  maxDetectionJsonBytes: number;
  maxHistory: number;
}

export const DEFAULT_CONFIG: Readonly<AppConfig> = Object.freeze({
  host: "127.0.0.1",
  port: 3000,
  mongodbUri: "mongodb://127.0.0.1:27020",
  mongodbDb: "frames_test",
  maxPayloadBytes: 15 * 1024 * 1024,
  maxDetectionJsonBytes: 1024 * 1024,
  maxHistory: 20,
});

type Env = Record<string, string | undefined>;

function readString(env: Env, name: string, fallback: string): string {
  const raw = env[name];
  if (raw === undefined) {
    return fallback;
  }

  const value = raw.trim();
  if (value.length === 0) {
    throw new Error(`${name} no puede estar vacía.`);
  }

  return value;
}

function readInteger(
  env: Env,
  name: string,
  fallback: number,
  range: { min: number; max?: number },
): number {
  const raw = env[name];
  if (raw === undefined) {
    return fallback;
  }

  const value = Number(raw);
  const max = range.max ?? Number.MAX_SAFE_INTEGER;
  if (!Number.isInteger(value) || value < range.min || value > max) {
    throw new Error(`${name} debe ser un entero entre ${range.min} y ${max}.`);
  }

  return value;
}

export function loadConfig(env: Env = process.env): AppConfig {
  return {
    host: readString(env, "HOST", DEFAULT_CONFIG.host),
    port: readInteger(env, "PORT", DEFAULT_CONFIG.port, { min: 1, max: 65535 }),
    mongodbUri: readString(env, "MONGODB_URI", DEFAULT_CONFIG.mongodbUri),
    mongodbDb: readString(env, "MONGODB_DB", DEFAULT_CONFIG.mongodbDb),
    maxPayloadBytes: readInteger(env, "MAX_PAYLOAD_BYTES", DEFAULT_CONFIG.maxPayloadBytes, { min: 1 }),
    maxDetectionJsonBytes: readInteger(
      env,
      "MAX_DETECTION_JSON_BYTES",
      DEFAULT_CONFIG.maxDetectionJsonBytes,
      { min: 1 },
    ),
    maxHistory: readInteger(env, "MAX_HISTORY", DEFAULT_CONFIG.maxHistory, { min: 1 }),
  };
}
