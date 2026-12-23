import { BackendError } from "../types/backend";
import type { AckMessage, EndedMessage } from "../types/backend";

export const BACKEND_TIMEOUT_MS = 10_000;
const MAX_BINARY_BYTES = 15 * 1024 * 1024;

type ExpectedResponse = "saved" | "ended";

interface PendingResponse {
  expected: ExpectedResponse;
  resolve: (message: AckMessage | EndedMessage) => void;
  reject: (error: Error) => void;
  timer: number;
}

interface BackendSocketCallbacks {
  onFailure: (message: string) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export class BackendSocket {
  private readonly ws: WebSocket;
  private readonly callbacks: BackendSocketCallbacks;
  private openState: "connecting" | "open" | "closed" = "connecting";
  private intentionalClose = false;
  private failureNotified = false;
  private openResolve: (() => void) | null = null;
  private openReject: ((error: Error) => void) | null = null;
  private openTimer: number | null = null;
  private pending: PendingResponse | null = null;
  private lastError: Error | null = null;

  constructor(url: string, callbacks: BackendSocketCallbacks) {
    this.callbacks = callbacks;
    this.ws = new WebSocket(url);
    this.ws.addEventListener("open", () => this.handleOpen());
    this.ws.addEventListener("message", (event) => this.handleMessage(event));
    this.ws.addEventListener("close", (event) => this.handleClose(event));
  }

  waitOpen(timeoutMs = BACKEND_TIMEOUT_MS): Promise<void> {
    if (this.openState === "open") {
      return Promise.resolve();
    }
    if (this.openState === "closed") {
      return Promise.reject(
        this.lastError ?? new Error("Could not connect to the backend WebSocket."),
      );
    }

    return new Promise<void>((resolve, reject) => {
      this.openResolve = resolve;
      this.openReject = reject;
      this.openTimer = window.setTimeout(() => {
        const error = new Error("Timed out connecting to the backend WebSocket.");
        this.rejectOpen(error);
        this.close();
      }, timeoutMs);
    });
  }

  async sendBinaryAndWait(blob: Blob): Promise<AckMessage> {
    this.assertBinaryPayload(blob);
    const message = await this.sendAndWait(blob, "saved");
    if (message.type !== "saved") {
      throw new Error("The backend sent an unexpected response.");
    }
    return message;
  }

  async sendDetectionAndWait(detection: object, frame: Blob): Promise<AckMessage> {
    this.assertBinaryPayload(frame);
    if (this.ws.readyState !== WebSocket.OPEN || this.openState !== "open") {
      throw this.lastError ?? new Error("The connection to the backend WebSocket is not open.");
    }

    const response = this.expect("saved");
    try {
      this.ws.send(JSON.stringify(detection));
      this.ws.send(frame);
    } catch {
      this.rejectPending(new Error("The message could not be sent to the backend."));
    }

    const message = await response;
    if (message.type !== "saved") {
      throw new Error("The backend sent an unexpected response.");
    }
    return message;
  }

  async sendEndAndWait(): Promise<void> {
    const message = await this.sendAndWait(JSON.stringify({ type: "end" }), "ended");
    if (message.type !== "ended") {
      throw new Error("The backend sent an unexpected response.");
    }
  }

  close(): void {
    if (this.intentionalClose) {
      return;
    }
    this.intentionalClose = true;

    const error = new Error("The connection was closed.");
    this.rejectPending(error);
    if (this.openState === "connecting") {
      this.openState = "closed";
      this.rejectOpen(error);
    } else {
      this.openState = "closed";
    }

    if (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN) {
      this.ws.close();
    }
  }

  private assertBinaryPayload(blob: Blob): void {
    if (blob.size === 0) {
      throw new Error("The payload is empty.");
    }
    if (blob.size > MAX_BINARY_BYTES) {
      throw new Error("The payload exceeds the backend limit of 15 MiB.");
    }
  }

  private async sendAndWait(
    payload: string | Blob,
    expected: ExpectedResponse,
  ): Promise<AckMessage | EndedMessage> {
    const response = this.expect(expected);
    if (this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(payload);
      } catch {
        this.rejectPending(new Error("The message could not be sent to the backend."));
      }
    }
    return await response;
  }

  private expect(expected: ExpectedResponse): Promise<AckMessage | EndedMessage> {
    if (this.ws.readyState !== WebSocket.OPEN || this.openState !== "open") {
      return Promise.reject(
        this.lastError ?? new Error("The connection to the backend WebSocket is not open."),
      );
    }
    if (this.pending !== null) {
      return Promise.reject(new Error("Another backend request is still in progress."));
    }

    return new Promise<AckMessage | EndedMessage>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (this.pending?.timer === timer) {
          this.rejectPending(new Error("Timed out waiting for the backend response."));
        }
      }, BACKEND_TIMEOUT_MS);
      this.pending = { expected, resolve, reject, timer };
    });
  }

  private rejectPending(error: Error): void {
    const pending = this.pending;
    if (pending === null) {
      return;
    }
    this.pending = null;
    window.clearTimeout(pending.timer);
    pending.reject(error);
  }

  private rejectOpen(error: Error): void {
    if (this.openTimer !== null) {
      window.clearTimeout(this.openTimer);
      this.openTimer = null;
    }
    const reject = this.openReject;
    this.openResolve = null;
    this.openReject = null;
    reject?.(error);
  }

  private handleOpen(): void {
    if (this.openState !== "connecting") {
      return;
    }
    this.openState = "open";
    if (this.openTimer !== null) {
      window.clearTimeout(this.openTimer);
      this.openTimer = null;
    }
    const resolve = this.openResolve;
    this.openResolve = null;
    this.openReject = null;
    resolve?.();
  }

  private handleClose(event: CloseEvent): void {
    const wasOpen = this.openState === "open";
    this.openState = "closed";

    let reason: string;
    if (event.code === 1009) {
      reason = "The message exceeds the backend size limit (WebSocket code 1009).";
    } else if (!wasOpen && !this.intentionalClose) {
      reason = "Could not connect to the backend WebSocket. Check that the backend is running.";
    } else if (event.code === 1005 || event.code === 1006) {
      reason = "The connection to the backend WebSocket was lost.";
    } else {
      reason = `The connection to the backend WebSocket was closed (code ${event.code}).`;
    }

    const error = new Error(reason);
    this.lastError = error;
    this.rejectOpen(error);
    this.rejectPending(error);

    if (wasOpen && !this.intentionalClose && !this.failureNotified) {
      this.failureNotified = true;
      this.callbacks.onFailure(reason);
    }
  }

  private handleMessage(event: MessageEvent): void {
    if (typeof event.data !== "string") {
      this.protocolFailure("The backend sent an unexpected binary response.");
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(event.data);
    } catch {
      this.protocolFailure("The backend sent an invalid response.");
      return;
    }

    if (!isRecord(parsed) || typeof parsed.type !== "string") {
      this.protocolFailure("The backend sent an unexpected response.");
      return;
    }

    if (parsed.type === "saved") {
      if (typeof parsed.id !== "string" || typeof parsed.receivedAt !== "string") {
        this.protocolFailure("The backend sent an invalid acknowledgement.");
        return;
      }
      this.resolvePending("saved", {
        type: "saved",
        id: parsed.id,
        receivedAt: parsed.receivedAt,
      });
      return;
    }

    if (parsed.type === "ended") {
      this.resolvePending("ended", { type: "ended" });
      return;
    }

    if (parsed.type === "error") {
      const code = typeof parsed.code === "string" ? parsed.code : "UNKNOWN";
      const error = new BackendError(code);
      if (this.pending !== null) {
        this.rejectPending(error);
        return;
      }
      this.protocolFailure(error.message);
      return;
    }

    this.protocolFailure("The backend sent an unexpected response.");
  }

  private resolvePending(expected: ExpectedResponse, message: AckMessage | EndedMessage): void {
    const pending = this.pending;
    if (pending === null) {
      return;
    }
    if (pending.expected !== expected) {
      this.rejectPending(new Error("The backend sent an unexpected response."));
      return;
    }
    this.pending = null;
    window.clearTimeout(pending.timer);
    pending.resolve(message);
  }

  private protocolFailure(message: string): void {
    if (this.pending !== null) {
      this.rejectPending(new Error(message));
      return;
    }
    if (!this.intentionalClose && !this.failureNotified) {
      this.failureNotified = true;
      this.callbacks.onFailure(message);
    }
  }
}
