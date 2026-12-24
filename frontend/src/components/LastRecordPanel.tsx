import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { formatBytes, formatReceivedAt } from "../lib/lastRecord";
import type { LastRecord } from "../lib/lastRecord";
import { monoFontFamily, palette } from "../theme";

type VideoRecord = Extract<LastRecord, { kind: "video" }>;
type DetectionRecord = Extract<LastRecord, { kind: "detection" }>;

const PREVIEW_TIMEOUT_MS = 5000;

const previewCanvasStyle: CSSProperties = {
  width: "100%",
  height: "auto",
  borderRadius: 4,
  background: "#0c0c0b",
  border: `1px solid ${palette.line}`,
};

interface LastRecordPanelProps {
  record: LastRecord | null;
}

export function LastRecordPanel({ record }: LastRecordPanelProps) {
  if (record === null) {
    return null;
  }

  if (record.kind === "empty") {
    return (
      <Alert severity="info" sx={{ mt: 2.5 }}>
        No saved records found for this mode yet.
      </Alert>
    );
  }

  const recordKey = `${record.id}-${record.receivedAt}`;

  if (record.kind === "video") {
    return (
      <Box sx={{ mt: 2.5 }}>
        <VideoRecordPreview key={recordKey} record={record} />
      </Box>
    );
  }

  return (
    <Box sx={{ mt: 2.5 }}>
      <DetectionRecordPreview key={recordKey} record={record} />
    </Box>
  );
}

function VideoRecordPreview({ record }: { record: VideoRecord }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video === null || canvas === null) {
      return;
    }

    let cancelled = false;
    let loaded = false;
    let frameId = 0;
    let timeoutId: number | undefined;

    setStatus("loading");
    const objectUrl = URL.createObjectURL(record.blob);
    setDownloadUrl(objectUrl);

    const stopDrawing = (): void => {
      if (frameId !== 0) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    const showFallback = (): void => {
      if (cancelled) {
        return;
      }
      loaded = true;
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
        timeoutId = undefined;
      }
      stopDrawing();
      setStatus("fallback");
    };

    const draw = (): void => {
      if (cancelled) {
        return;
      }
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
        const ctx = canvas.getContext("2d");
        if (ctx !== null) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        }
      }
      frameId = requestAnimationFrame(draw);
    };

    const handleLoaded = (): void => {
      if (cancelled || loaded) {
        return;
      }
      if (video.videoWidth === 0 || video.videoHeight === 0) {
        showFallback();
        return;
      }
      loaded = true;
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
        timeoutId = undefined;
      }
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      video.loop = true;
      video.muted = true;
      setStatus("ready");
      frameId = requestAnimationFrame(draw);
      void video.play().catch(() => {
        if (!cancelled) {
          showFallback();
        }
      });
    };

    const handleError = (): void => showFallback();

    timeoutId = window.setTimeout(() => {
      if (!loaded) {
        showFallback();
      }
    }, PREVIEW_TIMEOUT_MS);

    video.addEventListener("loadeddata", handleLoaded);
    video.addEventListener("error", handleError);
    video.src = objectUrl;
    video.load();

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
      video.removeEventListener("loadeddata", handleLoaded);
      video.removeEventListener("error", handleError);
      stopDrawing();
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
    };
  }, [record.blob]);

  const downloadName = record.mode === "stream" ? "stream-clip.webm" : "video.webm";

  return (
    <Box>
      <video ref={videoRef} muted playsInline style={{ display: "none" }} />

      {status === "loading" && (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", py: 2 }}>
          <CircularProgress size={16} thickness={5} />
          <Typography variant="body2" color="text.secondary">
            Loading saved video…
          </Typography>
        </Stack>
      )}

      {status === "fallback" && (
        <Alert severity={record.mode === "stream" ? "warning" : "error"} sx={{ mb: 2 }}>
          {record.mode === "stream"
            ? "The last stream clip could not be decoded as a standalone video in this browser. You can still download the WebM file and check its metadata."
            : "The saved video could not be decoded in this browser."}
        </Alert>
      )}

      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        aria-label="Last saved video"
        style={{
          ...previewCanvasStyle,
          display: status === "ready" ? "block" : "none",
          maxWidth: 760,
        }}
      />

      {status === "fallback" && (
        <Paper variant="outlined" sx={{ p: 2.5, maxWidth: 760 }}>
          <Stack spacing={2} sx={{ alignItems: "flex-start" }}>
            <Box
              sx={{
                display: "grid",
                gap: 2,
                width: "100%",
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
              }}
            >
              <DataField label="Size" value={formatBytes(record.sizeBytes)} />
              <DataField label="Received" value={formatReceivedAt(record.receivedAt)} />
            </Box>
            {downloadUrl !== null && (
              <Button
                component="a"
                href={downloadUrl}
                download={downloadName}
                variant="outlined"
                size="small"
              >
                Download WebM
              </Button>
            )}
          </Stack>
        </Paper>
      )}
    </Box>
  );
}

function getField(value: unknown, key: string): unknown {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return (value as Record<string, unknown>)[key];
  }
  return undefined;
}

function getStringField(value: unknown, key: string): string | null {
  const field = getField(value, key);
  return typeof field === "string" && field !== "" ? field : null;
}

function getNumberField(value: unknown, key: string): number | null {
  const field = getField(value, key);
  return typeof field === "number" && Number.isFinite(field) ? field : null;
}

interface DataFieldProps {
  label: string;
  value: string;
}

function DataField({ label, value }: DataFieldProps) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography
        component="span"
        sx={{ display: "block", fontSize: "0.75rem", color: "text.secondary", mb: 0.25 }}
      >
        {label}
      </Typography>
      <Typography
        component="span"
        sx={{
          display: "block",
          fontFamily: monoFontFamily,
          fontSize: "0.875rem",
          lineHeight: 1.5,
          overflowWrap: "anywhere",
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

function DetectionRecordPreview({ record }: { record: DetectionRecord }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) {
      return;
    }

    let cancelled = false;
    setStatus("loading");
    const objectUrl = URL.createObjectURL(record.frameBlob);
    const image = new Image();

    image.onload = () => {
      if (cancelled) {
        return;
      }
      const width = image.naturalWidth > 0 ? image.naturalWidth : 1280;
      const height = image.naturalHeight > 0 ? image.naturalHeight : 720;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx === null) {
        setStatus("error");
        return;
      }
      ctx.drawImage(image, 0, 0, width, height);
      setStatus("ready");
    };
    image.onerror = () => {
      if (!cancelled) {
        setStatus("error");
      }
    };
    image.src = objectUrl;

    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(objectUrl);
    };
  }, [record.frameBlob]);

  const gesture = getStringField(record.detection, "gesture") ?? "—";
  const handedness = getStringField(record.detection, "handedness") ?? "—";
  const confidenceValue = getNumberField(record.detection, "confidence");
  const confidence =
    confidenceValue !== null
      ? `${(confidenceValue * 100).toFixed(1)}% (${confidenceValue.toFixed(2)})`
      : "—";

  return (
    <Box
      sx={{
        display: "grid",
        gap: 2.5,
        gridTemplateColumns: { xs: "1fr", md: "minmax(0, 7fr) minmax(0, 5fr)" },
        alignItems: "start",
      }}
    >
      <Box>
        {status === "loading" && (
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", py: 2 }}>
            <CircularProgress size={16} thickness={5} />
            <Typography variant="body2" color="text.secondary">
              Loading saved frame…
            </Typography>
          </Stack>
        )}

        {status === "error" && (
          <Alert severity="error" sx={{ mb: 2 }}>
            The saved frame could not be decoded.
          </Alert>
        )}

        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          aria-label="Last saved detection frame"
          style={{
            ...previewCanvasStyle,
            display: status === "ready" ? "block" : "none",
          }}
        />
      </Box>

      <Paper variant="outlined" sx={{ p: 2.5, backgroundColor: "transparent" }}>
        <Typography
          component="h3"
          sx={{ fontSize: "0.75rem", color: "text.secondary", mb: 2 }}
        >
          Saved detection
        </Typography>
        <Box
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))" },
          }}
        >
          <DataField label="Gesture" value={gesture} />
          <DataField label="Confidence" value={confidence} />
          <DataField label="Handedness" value={handedness} />
          <DataField label="Received" value={formatReceivedAt(record.receivedAt)} />
        </Box>
      </Paper>
    </Box>
  );
}
