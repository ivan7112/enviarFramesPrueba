import type { GestureRecognizer } from "@mediapipe/tasks-vision";
import { WS_URL } from "../config";
import { WS_PATHS } from "../types/backend";
import type { AckMessage, SessionMode } from "../types/backend";
import { BackendSocket } from "./backendSocket";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  canvasToJpegBlob,
  captureCanvasStream,
  clearCanvas,
  drawMirroredVideo,
  getCanvasContext,
  openCamera,
  startCanvasPreview,
  stopStream,
} from "./cameraCanvas";
import { ClipRecorder, FullVideoRecorder, pickWebmMimeType } from "./clipRecorder";
import { drawHandOverlay, interpretGestureResult } from "./gestureModel";
import type { HandOverlay } from "./gestureModel";

const DETECTION_INTERVAL_MS = 200;
const DETECTION_JPEG_QUALITY = 0.7;

export type SessionPhase = "idle" | "starting" | "active" | "finishing";

export interface SessionSnapshot {
  phase: SessionPhase;
  savedCount: number;
  lastAck: AckMessage | null;
}

export interface MonitoringSessionOptions {
  mode: SessionMode;
  framesPerChunk: number;
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  recognizer: GestureRecognizer | null;
  onStateChange: (snapshot: SessionSnapshot) => void;
  onError: (message: string) => void;
}

function delay(ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message.trim() !== "") {
    return error.message;
  }
  return "An unexpected error occurred.";
}

export class MonitoringSession {
  private readonly options: MonitoringSessionOptions;
  private readonly abortController = new AbortController();
  private phase: SessionPhase = "idle";
  private savedCount = 0;
  private lastAck: AckMessage | null = null;
  private aborted = false;
  private endRequested = false;
  private cameraStream: MediaStream | null = null;
  private canvasStream: MediaStream | null = null;
  private socket: BackendSocket | null = null;
  private stopPreview: (() => void) | null = null;
  private fullRecorder: FullVideoRecorder | null = null;
  private clipRecorder: ClipRecorder | null = null;
  private sendTail: Promise<void> = Promise.resolve();
  private inferenceStopRequested = false;
  private inferencePromise: Promise<void> | null = null;
  private latestOverlay: HandOverlay = { landmarks: null, detection: null };
  private lastDetectedGesture: string | null = null;

  constructor(options: MonitoringSessionOptions) {
    this.options = options;
  }

  async start(): Promise<void> {
    if (this.phase !== "idle" || this.aborted) {
      return;
    }
    this.setPhase("starting");

    try {
      const { canvas, video } = this.options;
      canvas.width = CANVAS_WIDTH;
      canvas.height = CANVAS_HEIGHT;
      clearCanvas(canvas);

      const camera = await openCamera(video, this.abortController.signal);
      if (this.aborted) {
        stopStream(camera.stream);
        if (video.srcObject === camera.stream) {
          video.srcObject = null;
        }
        video.pause();
        return;
      }
      this.cameraStream = camera.stream;

      this.startPreview();

      const socketUrl = `${WS_URL}${WS_PATHS[this.options.mode]}`;
      const socket = new BackendSocket(socketUrl, {
        onFailure: (message) => this.fail(new Error(message)),
      });
      this.socket = socket;
      await socket.waitOpen();
      if (this.aborted) {
        return;
      }

      this.startModePipeline(camera.fps);
      if (this.aborted) {
        return;
      }

      this.setPhase("active");
    } catch (error) {
      if (this.aborted) {
        return;
      }
      this.fail(error);
    }
  }

  async end(): Promise<void> {
    if (this.aborted || this.endRequested) {
      return;
    }
    if (this.phase === "starting") {
      this.cancelSession();
      return;
    }
    if (this.phase !== "active") {
      return;
    }

    this.endRequested = true;
    this.setPhase("finishing");

    try {
      await this.finishByMode();
      if (this.aborted) {
        return;
      }
      this.completeSuccess();
    } catch (error) {
      if (this.aborted) {
        return;
      }
      this.fail(error);
    }
  }

  dispose(): void {
    if (this.aborted) {
      return;
    }
    this.aborted = true;
    this.abortController.abort();
    this.cleanup();
  }

  private setPhase(phase: SessionPhase): void {
    this.phase = phase;
    this.emit();
  }

  private emit(): void {
    this.options.onStateChange({
      phase: this.phase,
      savedCount: this.savedCount,
      lastAck: this.lastAck,
    });
  }

  private startPreview(): void {
    const { canvas, video, mode } = this.options;
    this.stopPreview?.();
    this.stopPreview = startCanvasPreview(
      canvas,
      video,
      mode === "detection" ? (ctx) => this.drawOverlay(ctx, canvas) : undefined,
    );
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
    const video = this.options.video;
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }
    drawHandOverlay(
      ctx,
      canvas,
      video.videoWidth,
      video.videoHeight,
      this.latestOverlay,
    );
  }

  private renderDetectionFrame(): void {
    const { canvas, video } = this.options;
    const ctx = getCanvasContext(canvas);
    drawMirroredVideo(ctx, video, canvas);
    this.drawOverlay(ctx, canvas);
  }

  private startModePipeline(fps: number): void {
    const mode = this.options.mode;

    if (mode === "video") {
      const mimeType = pickWebmMimeType();
      const stream = this.createCanvasStream(fps);
      const recorder = new FullVideoRecorder(stream, mimeType, {
        onError: (error) => this.fail(error),
      });
      this.fullRecorder = recorder;
      recorder.start();
      return;
    }

    if (mode === "stream") {
      const mimeType = pickWebmMimeType();
      const stream = this.createCanvasStream(fps);
      const intervalMs = (this.options.framesPerChunk / fps) * 1000;
      if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
        throw new Error("The stream interval is not valid.");
      }

      const recorder = new ClipRecorder(stream, mimeType, intervalMs, {
        onClip: (clip) => {
          this.enqueueSend(async () => {
            const ack = await this.requireSocket().sendBinaryAndWait(clip);
            this.recordAck(ack);
          });
        },
        onError: (error) => this.fail(error),
      });
      this.clipRecorder = recorder;
      recorder.start();
      return;
    }

    if (this.options.recognizer === null) {
      throw new Error("The gesture recognition model is not ready.");
    }
    this.inferenceStopRequested = false;
    this.inferencePromise = this.runDetectionLoop(this.options.recognizer);
  }

  private createCanvasStream(fps: number): MediaStream {
    const stream = captureCanvasStream(this.options.canvas, fps);
    this.canvasStream = stream;
    return stream;
  }

  private enqueueSend(task: () => Promise<void>): void {
    this.sendTail = this.sendTail
      .then(async () => {
        if (this.aborted) {
          return;
        }
        await task();
      })
      .catch((error: unknown) => {
        this.fail(error);
      });
  }

  private async drainSends(): Promise<void> {
    let tail: Promise<void>;
    do {
      tail = this.sendTail;
      await tail;
    } while (tail !== this.sendTail);
  }

  private recordAck(ack: AckMessage): void {
    this.savedCount += 1;
    this.lastAck = ack;
    this.emit();
  }

  private requireSocket(): BackendSocket {
    if (this.socket === null) {
      throw new Error("The backend connection is not available.");
    }
    return this.socket;
  }

  private async runDetectionLoop(recognizer: GestureRecognizer): Promise<void> {
    const { canvas, video } = this.options;
    let lastTimestamp = 0;

    while (!this.inferenceStopRequested && !this.aborted) {
      const startedAt = performance.now();

      try {
        if (
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          const timestamp = Math.max(Math.round(performance.now()), lastTimestamp + 1);
          lastTimestamp = timestamp;
          const result = recognizer.recognizeForVideo(video, timestamp);
          const observation = interpretGestureResult(result);
          this.latestOverlay = {
            landmarks: observation.landmarks,
            detection: observation.detection,
          };

          const shouldSend = this.updateGestureTrigger(observation.detection?.gesture ?? null);
          if (shouldSend && observation.detection !== null) {
            this.renderDetectionFrame();
            const frameBlob = await canvasToJpegBlob(canvas, DETECTION_JPEG_QUALITY);
            if (this.aborted) {
              return;
            }
            const detection = observation.detection;
            this.enqueueSend(async () => {
              const ack = await this.requireSocket().sendDetectionAndWait(detection, frameBlob);
              this.recordAck(ack);
            });
          }
        }
      } catch (error) {
        if (!this.aborted) {
          const detail = describeError(error);
          this.fail(new Error(`Gesture detection failed: ${detail}`));
        }
        return;
      }

      const elapsed = performance.now() - startedAt;
      const remaining = Math.max(0, DETECTION_INTERVAL_MS - elapsed);
      // Always yield so End can interrupt promptly even when inference takes longer than the interval.
      await delay(remaining);
    }
  }

  private updateGestureTrigger(gesture: string | null): boolean {
    if (gesture === null) {
      this.lastDetectedGesture = null;
      return false;
    }
    if (gesture === this.lastDetectedGesture) {
      return false;
    }
    this.lastDetectedGesture = gesture;
    return true;
  }

  private async finishByMode(): Promise<void> {
    const mode = this.options.mode;

    if (mode === "video") {
      const recorder = this.fullRecorder;
      if (recorder === null) {
        throw new Error("The video recording is not active.");
      }
      const blob = await recorder.stop();
      if (this.aborted) {
        return;
      }
      if (blob.size === 0) {
        throw new Error("No video data was recorded.");
      }
      const ack = await this.requireSocket().sendBinaryAndWait(blob);
      this.recordAck(ack);
      return;
    }

    if (mode === "stream") {
      const recorder = this.clipRecorder;
      if (recorder !== null) {
        await recorder.stop();
      }
      await this.drainSends();
      if (this.aborted) {
        return;
      }
      await this.requireSocket().sendEndAndWait();
      return;
    }

    this.inferenceStopRequested = true;
    if (this.inferencePromise !== null) {
      await this.inferencePromise;
    }
    if (this.aborted) {
      return;
    }
    await this.drainSends();
  }

  private completeSuccess(): void {
    if (this.aborted) {
      return;
    }
    this.aborted = true;
    this.abortController.abort();
    this.cleanup();
    this.phase = "idle";
    this.emit();
  }

  private cancelSession(): void {
    if (this.aborted) {
      return;
    }
    this.aborted = true;
    this.abortController.abort();
    this.cleanup();
    this.phase = "idle";
    this.emit();
  }

  private fail(error: unknown): void {
    if (this.aborted) {
      return;
    }
    this.aborted = true;
    this.abortController.abort();
    const message = describeError(error);
    this.cleanup();
    this.phase = "idle";
    this.options.onError(message);
    this.emit();
  }

  private cleanup(): void {
    this.inferenceStopRequested = true;

    this.stopPreview?.();
    this.stopPreview = null;

    this.fullRecorder?.abort();
    this.fullRecorder = null;
    this.clipRecorder?.abort();
    this.clipRecorder = null;

    stopStream(this.canvasStream);
    this.canvasStream = null;
    stopStream(this.cameraStream);
    this.cameraStream = null;

    const video = this.options.video;
    video.pause();
    video.srcObject = null;

    const socket = this.socket;
    this.socket = null;
    socket?.close();

    this.latestOverlay = { landmarks: null, detection: null };
    this.lastDetectedGesture = null;
    clearCanvas(this.options.canvas);
  }
}
