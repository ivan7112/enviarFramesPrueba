import { FilesetResolver, GestureRecognizer } from "@mediapipe/tasks-vision";
import type {
  GestureRecognizerResult,
  NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import { mapNormalizedPointToMirroredCanvas } from "./cameraCanvas";

const WASM_BASE_PATH = "/mediapipe/wasm";
const MODEL_ASSET_PATH = "/models/gesture_recognizer.task";
export const GESTURE_CONFIDENCE_THRESHOLD = 0.5;

const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

export interface GestureDetectionPayload {
  gesture: string;
  confidence: number;
  handedness: string;
}

export interface HandOverlay {
  landmarks: NormalizedLandmark[] | null;
  detection: GestureDetectionPayload | null;
}

async function createGestureRecognizer(): Promise<GestureRecognizer> {
  const vision = await FilesetResolver.forVisionTasks(WASM_BASE_PATH);
  try {
    return await GestureRecognizer.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_ASSET_PATH,
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numHands: 1,
    });
  } catch {
    return await GestureRecognizer.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_ASSET_PATH,
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      numHands: 1,
    });
  }
}

let recognizerPromise: Promise<GestureRecognizer> | null = null;

export function loadGestureRecognizer(): Promise<GestureRecognizer> {
  if (recognizerPromise === null) {
    recognizerPromise = createGestureRecognizer().catch((error: unknown) => {
      recognizerPromise = null;
      throw error;
    });
  }
  return recognizerPromise;
}

export function describeModelError(error: unknown): string {
  const detail =
    error instanceof Error && error.message.trim() !== "" ? ` (${error.message})` : "";
  return `The gesture recognition model could not be loaded${detail}. Check that the local model files are available and try again.`;
}

export function interpretGestureResult(result: GestureRecognizerResult): HandOverlay {
  const landmarks = result.landmarks.length > 0 ? result.landmarks[0] ?? null : null;
  const categories = result.gestures.length > 0 ? result.gestures[0] ?? [] : [];

  const bestCategory = [...categories]
    .filter(
      (category) =>
        category.categoryName !== "" &&
        category.categoryName !== "None" &&
        category.score >= GESTURE_CONFIDENCE_THRESHOLD,
    )
    .sort((left, right) => right.score - left.score)[0];

  if (bestCategory === undefined) {
    return { landmarks, detection: null };
  }

  const handednessCategory = result.handedness[0]?.[0];
  const handedness =
    handednessCategory !== undefined && handednessCategory.categoryName !== ""
      ? handednessCategory.categoryName
      : "Unknown";

  return {
    landmarks,
    detection: {
      gesture: bestCategory.categoryName,
      confidence: Math.round(bestCategory.score * 1000) / 1000,
      handedness,
    },
  };
}

export function drawHandOverlay(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  videoWidth: number,
  videoHeight: number,
  overlay: HandOverlay,
): void {
  const { landmarks, detection } = overlay;

  if (landmarks !== null && landmarks.length > 0) {
    const points = landmarks.map((landmark) =>
      mapNormalizedPointToMirroredCanvas(
        landmark.x,
        landmark.y,
        videoWidth,
        videoHeight,
        canvas.width,
        canvas.height,
      ),
    );

    ctx.save();
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(94, 234, 212, 0.9)";
    for (const [startIndex, endIndex] of HAND_CONNECTIONS) {
      const start = points[startIndex];
      const end = points[endIndex];
      if (start === undefined || end === undefined) {
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
    }

    ctx.fillStyle = "#f8fafc";
    for (const point of points) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (detection !== null) {
    const label = `${detection.gesture} ${Math.round(detection.confidence * 100)}%`;
    ctx.save();
    ctx.font = "700 30px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.textBaseline = "top";
    const textWidth = ctx.measureText(label).width;
    const paddingX = 18;
    const paddingY = 12;
    const boxWidth = textWidth + paddingX * 2;
    const boxHeight = 30 + paddingY * 2;
    const x = 24;
    const y = 24;

    ctx.fillStyle = "rgba(2, 6, 23, 0.72)";
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, boxWidth, boxHeight, 12);
    } else {
      ctx.rect(x, y, boxWidth, boxHeight);
    }
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.fillText(label, x + paddingX, y + paddingY);
    ctx.restore();
  }
}
