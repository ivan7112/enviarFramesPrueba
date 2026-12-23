const WEBM_MIME_CANDIDATES = [
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
] as const;

export function pickWebmMimeType(): string {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder is not supported in this browser.");
  }

  for (const candidate of WEBM_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }

  throw new Error("This browser cannot record WebM video.");
}

interface FullVideoRecorderCallbacks {
  onError: (error: Error) => void;
}

export class FullVideoRecorder {
  private readonly stream: MediaStream;
  private readonly mimeType: string;
  private readonly callbacks: FullVideoRecorderCallbacks;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stopPromise: Promise<Blob> | null = null;
  private stopResolve: ((blob: Blob) => void) | null = null;
  private stopReject: ((error: Error) => void) | null = null;
  private finished = false;

  constructor(stream: MediaStream, mimeType: string, callbacks: FullVideoRecorderCallbacks) {
    this.stream = stream;
    this.mimeType = mimeType;
    this.callbacks = callbacks;
  }

  start(): void {
    const recorder = new MediaRecorder(this.stream, { mimeType: this.mimeType });
    this.recorder = recorder;
    this.chunks = [];

    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) {
        this.chunks.push(event.data);
      }
    });

    recorder.addEventListener("error", () => {
      this.fail(new Error("The video recording failed."));
    });

    recorder.addEventListener("stop", () => {
      if (this.finished) {
        return;
      }
      this.finished = true;
      const blob = new Blob(this.chunks, { type: this.mimeType });
      this.chunks = [];
      this.recorder = null;
      const resolve = this.stopResolve;
      this.stopResolve = null;
      this.stopReject = null;
      resolve?.(blob);
    });

    try {
      recorder.start();
    } catch {
      this.fail(new Error("The video recording could not be started."));
    }
  }

  stop(): Promise<Blob> {
    if (this.stopPromise !== null) {
      return this.stopPromise;
    }
    if (this.finished || this.recorder === null) {
      return Promise.reject(new Error("The video recording is not active."));
    }

    const recorder = this.recorder;
    this.stopPromise = new Promise<Blob>((resolve, reject) => {
      this.stopResolve = resolve;
      this.stopReject = reject;
    });

    try {
      if (recorder.state === "inactive") {
        this.fail(new Error("The video recording is not active."));
      } else {
        recorder.stop();
      }
    } catch {
      this.fail(new Error("The video recording could not be stopped."));
    }

    return this.stopPromise;
  }

  abort(): void {
    if (this.finished) {
      return;
    }
    this.finished = true;
    const error = new Error("The video recording was cancelled.");
    const reject = this.stopReject;
    this.stopResolve = null;
    this.stopReject = null;
    const recorder = this.recorder;
    this.recorder = null;
    this.chunks = [];
    if (recorder !== null && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // The recorder is already stopped or unavailable.
      }
    }
    reject?.(error);
  }

  private fail(error: Error): void {
    if (this.finished) {
      return;
    }
    this.finished = true;
    const reject = this.stopReject;
    this.stopResolve = null;
    this.stopReject = null;
    this.callbacks.onError(error);
    reject?.(error);
  }
}

interface ClipRecorderCallbacks {
  onClip: (clip: Blob) => void;
  onError: (error: Error) => void;
}

export class ClipRecorder {
  private readonly stream: MediaStream;
  private readonly mimeType: string;
  private readonly intervalMs: number;
  private readonly callbacks: ClipRecorderCallbacks;
  private stopped = false;
  private aborted = false;
  private loopPromise: Promise<void> | null = null;
  private activeStop: (() => void) | null = null;
  private activeRecorder: MediaRecorder | null = null;

  constructor(
    stream: MediaStream,
    mimeType: string,
    intervalMs: number,
    callbacks: ClipRecorderCallbacks,
  ) {
    this.stream = stream;
    this.mimeType = mimeType;
    this.intervalMs = intervalMs;
    this.callbacks = callbacks;
  }

  start(): void {
    if (this.loopPromise !== null) {
      return;
    }
    this.stopped = false;
    this.loopPromise = this.runLoop();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.activeStop?.();
    await this.loopPromise;
  }

  abort(): void {
    if (this.aborted) {
      return;
    }
    this.aborted = true;
    this.stopped = true;
    const recorder = this.activeRecorder;
    this.activeRecorder = null;
    this.activeStop = null;
    if (recorder !== null && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // The recorder is already stopped or unavailable.
      }
    }
  }

  private async runLoop(): Promise<void> {
    try {
      while (!this.stopped && !this.aborted) {
        const clip = await this.recordClip();
        if (this.aborted) {
          return;
        }
        if (clip !== null && clip.size > 0) {
          this.callbacks.onClip(clip);
        }
      }
    } catch (error) {
      if (!this.aborted) {
        this.callbacks.onError(
          error instanceof Error ? error : new Error("A stream clip could not be recorded."),
        );
      }
    }
  }

  private recordClip(): Promise<Blob | null> {
    return new Promise<Blob | null>((resolve, reject) => {
      if (this.aborted || this.stopped) {
        resolve(null);
        return;
      }

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(this.stream, { mimeType: this.mimeType });
      } catch {
        reject(new Error("A stream clip could not be started."));
        return;
      }

      const chunks: Blob[] = [];
      let settled = false;
      let timer: number | undefined;

      const currentStop = (): void => {
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // The recorder is already stopped or unavailable.
          }
        }
      };

      const cleanup = (): void => {
        if (timer !== undefined) {
          window.clearTimeout(timer);
        }
        if (this.activeRecorder === recorder) {
          this.activeRecorder = null;
          this.activeStop = null;
        }
      };

      const finish = (): void => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        resolve(new Blob(chunks, { type: this.mimeType }));
      };

      const fail = (error: Error): void => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        reject(error);
      };

      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      });
      recorder.addEventListener("error", () => {
        fail(new Error("A stream clip could not be recorded."));
      });
      recorder.addEventListener("stop", finish);

      this.activeRecorder = recorder;
      this.activeStop = currentStop;

      try {
        recorder.start();
      } catch {
        fail(new Error("A stream clip could not be started."));
        return;
      }

      if (this.stopped || this.aborted) {
        currentStop();
        return;
      }

      timer = window.setTimeout(currentStop, this.intervalMs);
    });
  }
}
