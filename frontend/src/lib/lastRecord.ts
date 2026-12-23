import { API_URL } from "../config";
import { LATEST_PATHS } from "../types/backend";
import type {
  LatestDetectionResponse,
  LatestMediaResponse,
  SessionMode,
} from "../types/backend";

export interface VideoLastRecord {
  kind: "video";
  mode: "video" | "stream";
  id: string;
  mimeType: string;
  sizeBytes: number;
  receivedAt: string;
  blob: Blob;
}

export interface DetectionLastRecord {
  kind: "detection";
  mode: "detection";
  id: string;
  receivedAt: string;
  detection: unknown;
  frameBlob: Blob;
  frameSizeBytes: number;
}

export interface EmptyLastRecord {
  kind: "empty";
  mode: SessionMode;
}

export type LastRecord = VideoLastRecord | DetectionLastRecord | EmptyLastRecord;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseMediaResponse(value: unknown): LatestMediaResponse {
  if (!isRecord(value)) {
    throw new Error("The backend returned an invalid response.");
  }

  const { id, mimeType, sizeBytes, receivedAt, dataBase64 } = value;
  if (
    typeof id !== "string" ||
    typeof mimeType !== "string" ||
    typeof sizeBytes !== "number" ||
    !Number.isFinite(sizeBytes) ||
    typeof receivedAt !== "string" ||
    typeof dataBase64 !== "string"
  ) {
    throw new Error("The backend returned an invalid response.");
  }

  return { id, mimeType, sizeBytes, receivedAt, dataBase64 };
}

function parseDetectionResponse(value: unknown): LatestDetectionResponse {
  if (!isRecord(value)) {
    throw new Error("The backend returned an invalid response.");
  }

  const { id, receivedAt, detection, frame } = value;
  if (
    typeof id !== "string" ||
    typeof receivedAt !== "string" ||
    !("detection" in value) ||
    !isRecord(frame) ||
    typeof frame.mimeType !== "string" ||
    typeof frame.sizeBytes !== "number" ||
    !Number.isFinite(frame.sizeBytes) ||
    typeof frame.dataBase64 !== "string"
  ) {
    throw new Error("The backend returned an invalid response.");
  }

  return {
    id,
    receivedAt,
    detection,
    frame: {
      mimeType: frame.mimeType,
      sizeBytes: frame.sizeBytes,
      dataBase64: frame.dataBase64,
    },
  };
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  let binary: string;
  try {
    binary = window.atob(value);
  } catch {
    throw new Error("The backend returned invalid base64 data.");
  }

  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export async function fetchLatestRecord(mode: SessionMode): Promise<LastRecord> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${LATEST_PATHS[mode]}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new Error("Could not reach the backend. Check that it is running and try again.");
  }

  if (response.status === 204) {
    return { kind: "empty", mode };
  }

  if (!response.ok) {
    throw new Error(`The backend returned HTTP ${response.status}.`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The backend returned invalid JSON.");
  }

  if (mode === "detection") {
    const data = parseDetectionResponse(payload);
    const mimeType = data.frame.mimeType !== "" ? data.frame.mimeType : "image/jpeg";
    return {
      kind: "detection",
      mode: "detection",
      id: data.id,
      receivedAt: data.receivedAt,
      detection: data.detection,
      frameBlob: new Blob([decodeBase64(data.frame.dataBase64)], { type: mimeType }),
      frameSizeBytes: data.frame.sizeBytes,
    };
  }

  const data = parseMediaResponse(payload);
  const mimeType = data.mimeType !== "" ? data.mimeType : "video/webm";
  return {
    kind: "video",
    mode,
    id: data.id,
    mimeType,
    sizeBytes: data.sizeBytes,
    receivedAt: data.receivedAt,
    blob: new Blob([decodeBase64(data.dataBase64)], { type: mimeType }),
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatReceivedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}
