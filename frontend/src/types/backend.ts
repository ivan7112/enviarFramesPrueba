export type SessionMode = "video" | "stream" | "detection";

export interface AckMessage {
  type: "saved";
  id: string;
  receivedAt: string;
}

export interface EndedMessage {
  type: "ended";
}

export class BackendError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(formatBackendError(code));
    this.name = "BackendError";
    this.code = code;
  }
}

const BACKEND_ERROR_MESSAGES: Record<string, string> = {
  INVALID_VIDEO: "The backend rejected the video: it must be a non-empty WebM file.",
  INVALID_FRAME: "The backend rejected the frame: it must be a valid JPEG image.",
  INVALID_DETECTION_JSON: "The backend rejected the detection data.",
  UNEXPECTED_MESSAGE: "The backend received an unexpected message.",
  VIDEO_ALREADY_RECEIVED: "This connection has already sent its video.",
  STREAM_ENDED: "The stream session has already ended.",
  STORAGE_ERROR: "The backend could not store the item.",
};

export function formatBackendError(code: string): string {
  const mapped = BACKEND_ERROR_MESSAGES[code];
  if (mapped !== undefined) {
    return `${mapped} (${code})`;
  }
  return `The backend returned an error (${code}).`;
}

export interface LatestMediaResponse {
  id: string;
  mimeType: string;
  sizeBytes: number;
  receivedAt: string;
  dataBase64: string;
}

export interface LatestDetectionResponse {
  id: string;
  receivedAt: string;
  detection: unknown;
  frame: {
    mimeType: string;
    sizeBytes: number;
    dataBase64: string;
  };
}

export const WS_PATHS: Record<SessionMode, string> = {
  video: "/ws/video",
  stream: "/ws/stream",
  detection: "/ws/detections",
};

export const LATEST_PATHS: Record<SessionMode, string> = {
  video: "/api/video/latest",
  stream: "/api/stream/latest",
  detection: "/api/detections/latest",
};
