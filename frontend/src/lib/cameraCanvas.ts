export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
export const FALLBACK_FPS = 30;

const CAMERA_METADATA_TIMEOUT_MS = 10_000;

export interface CameraInfo {
  stream: MediaStream;
  fps: number;
}

export interface CanvasPoint {
  x: number;
  y: number;
}

interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export type ForegroundDrawer = (
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
) => void;

function createAbortError(): Error {
  const error = new Error("The operation was cancelled.");
  error.name = "AbortError";
  return error;
}

function createCameraError(message: string): Error {
  const error = new Error(message);
  error.name = "CameraError";
  return error;
}

function describeCameraError(error: unknown): Error {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return createCameraError(
      "Camera access was denied. Allow camera permission in the browser and try again.",
    );
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return createCameraError("No camera was found on this device.");
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return createCameraError("The camera is already in use or cannot be accessed.");
  }
  if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError") {
    return createCameraError("The camera does not meet the requested video constraints.");
  }
  return createCameraError("The camera could not be started.");
}

function waitForVideoMetadata(video: HTMLVideoElement, signal?: AbortSignal): Promise<void> {
  if (video.readyState >= HTMLMediaElement.HAVE_METADATA && video.videoWidth > 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let timer: number | undefined;

    const cleanup = (): void => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
      video.removeEventListener("loadedmetadata", handleLoaded);
      video.removeEventListener("error", handleError);
      signal?.removeEventListener("abort", handleAbort);
    };

    const settle = (error?: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (error !== undefined) {
        reject(error);
      } else {
        resolve();
      }
    };

    const handleLoaded = (): void => settle();
    const handleError = (): void =>
      settle(createCameraError("The camera stream could not be played."));
    const handleAbort = (): void => settle(createAbortError());

    timer = window.setTimeout(() => {
      settle(createCameraError("Timed out while waiting for the camera image."));
    }, CAMERA_METADATA_TIMEOUT_MS);

    video.addEventListener("loadedmetadata", handleLoaded);
    video.addEventListener("error", handleError);
    signal?.addEventListener("abort", handleAbort, { once: true });

    if (signal?.aborted) {
      handleAbort();
    }
  });
}

export async function openCamera(
  video: HTMLVideoElement,
  signal?: AbortSignal,
): Promise<CameraInfo> {
  if (signal?.aborted) {
    throw createAbortError();
  }
  if (typeof navigator.mediaDevices?.getUserMedia !== "function") {
    throw createCameraError("Camera access is not supported in this browser.");
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
  } catch (error) {
    throw describeCameraError(error);
  }

  if (signal?.aborted) {
    stopStream(stream);
    throw createAbortError();
  }

  try {
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await waitForVideoMetadata(video, signal);
    if (signal?.aborted) {
      throw createAbortError();
    }
    await video.play();
  } catch (error) {
    stopStream(stream);
    if (video.srcObject === stream) {
      video.srcObject = null;
    }
    video.pause();
    if (error instanceof Error && (error.name === "AbortError" || error.name === "CameraError")) {
      throw error;
    }
    throw createCameraError("The camera stream could not be started.");
  }

  const track = stream.getVideoTracks()[0];
  const settings = track?.getSettings();
  const rawFrameRate = settings?.frameRate;
  const fps =
    typeof rawFrameRate === "number" && Number.isFinite(rawFrameRate) && rawFrameRate > 0
      ? rawFrameRate
      : FALLBACK_FPS;

  return { stream, fps };
}

export function stopStream(stream: MediaStream | null): void {
  if (stream === null) {
    return;
  }
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function getCoverCrop(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): CropRect {
  const sourceRatio = sourceWidth / sourceHeight;
  const targetRatio = targetWidth / targetHeight;

  if (sourceRatio > targetRatio) {
    const sw = sourceHeight * targetRatio;
    return { sx: (sourceWidth - sw) / 2, sy: 0, sw, sh: sourceHeight };
  }

  const sh = sourceWidth / targetRatio;
  return { sx: 0, sy: (sourceHeight - sh) / 2, sw: sourceWidth, sh };
}

export function getCanvasContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("The canvas 2D context is not available.");
  }
  return ctx;
}

export function drawMirroredVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): void {
  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;
  if (sourceWidth === 0 || sourceHeight === 0) {
    return;
  }

  const crop = getCoverCrop(sourceWidth, sourceHeight, canvas.width, canvas.height);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(
    video,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  ctx.restore();
}

export function mapNormalizedPointToMirroredCanvas(
  normalizedX: number,
  normalizedY: number,
  videoWidth: number,
  videoHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): CanvasPoint {
  const crop = getCoverCrop(videoWidth, videoHeight, canvasWidth, canvasHeight);
  const sourceX = normalizedX * videoWidth;
  const sourceY = normalizedY * videoHeight;
  const croppedX = (sourceX - crop.sx) / crop.sw;
  const croppedY = (sourceY - crop.sy) / crop.sh;

  return {
    x: (1 - croppedX) * canvasWidth,
    y: croppedY * canvasHeight,
  };
}

export function clearCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    return;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

export function startCanvasPreview(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  drawForeground?: ForegroundDrawer,
): () => void {
  let frameId = 0;
  let stopped = false;

  const render = (): void => {
    if (stopped) {
      return;
    }

    if (
      video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
      video.videoWidth > 0 &&
      video.videoHeight > 0
    ) {
      const ctx = canvas.getContext("2d");
      if (ctx !== null) {
        drawMirroredVideo(ctx, video, canvas);
        drawForeground?.(ctx, canvas);
      }
    }

    frameId = requestAnimationFrame(render);
  };

  frameId = requestAnimationFrame(render);

  return () => {
    stopped = true;
    cancelAnimationFrame(frameId);
  };
}

export function captureCanvasStream(canvas: HTMLCanvasElement, fps: number): MediaStream {
  if (typeof canvas.captureStream !== "function") {
    throw new Error("Canvas capture is not supported in this browser.");
  }
  return canvas.captureStream(fps);
}

export function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob === null) {
          reject(new Error("The camera frame could not be encoded as JPEG."));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}
