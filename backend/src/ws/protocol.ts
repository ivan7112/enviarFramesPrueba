import { WebSocket } from "ws";

export const VIDEO_MIME = "video/webm" as const;
export const FRAME_MIME = "image/jpeg" as const;

const WEBM_SIGNATURE = [0x1a, 0x45, 0xdf, 0xa3] as const;
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff] as const;

export type ErrorCode =
  | "INVALID_VIDEO"
  | "INVALID_FRAME"
  | "INVALID_DETECTION_JSON"
  | "UNEXPECTED_MESSAGE"
  | "VIDEO_ALREADY_RECEIVED"
  | "STREAM_ENDED"
  | "STORAGE_ERROR";

export interface AckMessage {
  type: "saved";
  id: string;
  receivedAt: string;
}

export interface EndedMessage {
  type: "ended";
}

export interface ErrorMessage {
  type: "error";
  code: ErrorCode;
  message: string;
}

type ServerMessage = AckMessage | EndedMessage | ErrorMessage;

export function toBuffer(data: WebSocket.RawData): Buffer {
  if (Buffer.isBuffer(data)) {
    return data;
  }

  if (Array.isArray(data)) {
    return Buffer.concat(data);
  }

  return Buffer.from(data);
}

export function isWebM(data: Buffer): boolean {
  if (data.byteLength < WEBM_SIGNATURE.length) {
    return false;
  }

  return WEBM_SIGNATURE.every((byte, index) => data[index] === byte);
}

export function isJpeg(data: Buffer): boolean {
  if (data.byteLength < JPEG_SIGNATURE.length) {
    return false;
  }

  return JPEG_SIGNATURE.every((byte, index) => data[index] === byte);
}

export function parseJsonObject(raw: Buffer): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw.toString("utf8"));
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }

    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function send(socket: WebSocket, payload: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

export function sendAck(
  socket: WebSocket,
  saved: { id: string; receivedAt: Date },
): void {
  send(socket, {
    type: "saved",
    id: saved.id,
    receivedAt: saved.receivedAt.toISOString(),
  });
}

export function sendEnded(socket: WebSocket): void {
  send(socket, { type: "ended" });
}

export function sendError(socket: WebSocket, code: ErrorCode, message: string): void {
  send(socket, { type: "error", code, message });
}

export function createTaskQueue(
  onError: (error: unknown) => void,
): (task: () => Promise<void>) => void {
  let tail: Promise<void> = Promise.resolve();

  return (task) => {
    tail = tail
      .then(task)
      .catch((error: unknown) => {
        onError(error);
      })
      .catch(() => undefined);
  };
}
