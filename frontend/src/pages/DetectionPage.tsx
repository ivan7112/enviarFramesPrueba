import { useEffect, useRef, useState } from "react";
import type { GestureRecognizer } from "@mediapipe/tasks-vision";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { LastRecordPanel } from "../components/LastRecordPanel";
import { ModeSelector } from "../components/ModeSelector";
import { SessionStatus } from "../components/SessionStatus";
import { useLastRecord } from "../hooks/useLastRecord";
import { useMonitoringSession } from "../hooks/useMonitoringSession";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../lib/cameraCanvas";
import { describeModelError, loadGestureRecognizer } from "../lib/gestureModel";
import type { SessionMode } from "../types/backend";

const DEFAULT_FRAMES_PER_CHUNK = 120;
const MIN_FRAMES = 1;
const MAX_FRAMES = 3600;

interface FramesValidation {
  valid: boolean;
  value: number;
}

function validateFrames(raw: string): FramesValidation {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, value: 0 };
  }
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < MIN_FRAMES || value > MAX_FRAMES) {
    return { valid: false, value: 0 };
  }
  return { valid: true, value };
}

export function DetectionPage() {
  const [selectedMode, setSelectedMode] = useState<SessionMode | null>(null);
  const [framesInput, setFramesInput] = useState(String(DEFAULT_FRAMES_PER_CHUNK));
  const [modelStatus, setModelStatus] = useState<"idle" | "loading" | "ready" | "error">(
    "idle",
  );
  const [modelError, setModelError] = useState<string | null>(null);
  const [recognizer, setRecognizer] = useState<GestureRecognizer | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const session = useMonitoringSession({ videoRef, canvasRef });
  const lastRecord = useLastRecord();

  const isSessionActive = session.phase !== "idle";

  useEffect(() => {
    if (selectedMode !== "detection" || modelStatus !== "idle") {
      return;
    }

    setModelStatus("loading");
    setModelError(null);

    void loadGestureRecognizer()
      .then((loaded) => {
        setRecognizer(loaded);
        setModelStatus("ready");
      })
      .catch((error: unknown) => {
        setModelStatus("error");
        setModelError(describeModelError(error));
      });
  }, [selectedMode, modelStatus]);

  const frames = validateFrames(framesInput);
  const isDetectionReady =
    selectedMode !== "detection" || (modelStatus === "ready" && recognizer !== null);
  const canStart =
    selectedMode !== null &&
    !isSessionActive &&
    (selectedMode !== "stream" || frames.valid) &&
    isDetectionReady;

  const handleSelectMode = (mode: SessionMode): void => {
    if (isSessionActive) {
      return;
    }
    setSelectedMode(mode);
  };

  const handleStart = (): void => {
    if (!canStart || selectedMode === null) {
      return;
    }
    const framesPerChunk =
      selectedMode === "stream" && frames.valid ? frames.value : DEFAULT_FRAMES_PER_CHUNK;
    session.startSession(
      selectedMode,
      framesPerChunk,
      selectedMode === "detection" ? recognizer : null,
    );
  };

  const handleEnd = (): void => {
    session.endSession();
  };

  const handleRetryModel = (): void => {
    setModelError(null);
    setModelStatus("idle");
  };

  const canGetLastRecord =
    selectedMode !== null && !isSessionActive && !lastRecord.loading;

  const handleGetLastRecord = (): void => {
    if (!canGetLastRecord || selectedMode === null) {
      return;
    }
    lastRecord.load(selectedMode);
  };

  return (
    <Stack spacing={3}>
      <Typography
        variant="h3"
        component="h1"
        sx={{ fontWeight: 800, letterSpacing: "-0.03em" }}
      >
        Detection
      </Typography>

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack spacing={2.5}>
          <ModeSelector
            selectedMode={selectedMode}
            disabled={isSessionActive}
            onSelect={handleSelectMode}
          />

          {selectedMode === "stream" && (
            <TextField
              label="Frames per chunk"
              type="number"
              value={framesInput}
              onChange={(event) => setFramesInput(event.target.value)}
              disabled={isSessionActive}
              error={!frames.valid}
              helperText={
                frames.valid
                  ? "A clip will be recorded and sent every X camera frames."
                  : `Enter a whole number between ${MIN_FRAMES} and ${MAX_FRAMES}.`
              }
              sx={{ maxWidth: 300 }}
              slotProps={{
                htmlInput: { min: MIN_FRAMES, max: MAX_FRAMES, step: 1 },
              }}
            />
          )}

          {selectedMode === "detection" && modelStatus === "loading" && (
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <CircularProgress size={20} />
              <Typography variant="body2" color="text.secondary">
                Loading gesture model…
              </Typography>
            </Stack>
          )}

          {selectedMode === "detection" && modelStatus === "error" && (
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={handleRetryModel}>
                  Retry
                </Button>
              }
            >
              {modelError ?? "The gesture recognition model could not be loaded."}
            </Alert>
          )}

          <Stack direction="row" spacing={1.5}>
            {!isSessionActive && (
              <Button
                variant="contained"
                size="large"
                onClick={handleStart}
                disabled={!canStart}
              >
                Start
              </Button>
            )}
            {isSessionActive && (
              <Button
                variant="contained"
                color="error"
                size="large"
                onClick={handleEnd}
                disabled={session.phase === "finishing"}
              >
                End
              </Button>
            )}
          </Stack>
        </Stack>
      </Paper>

      <Box
        sx={{
          display: isSessionActive ? "block" : "none",
          width: "100%",
          maxWidth: 960,
          mx: "auto",
        }}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          aria-label="Camera preview"
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            aspectRatio: "16 / 9",
            borderRadius: 10,
            background: "#000",
            border: "1px solid rgba(148, 163, 184, 0.24)",
          }}
        />
      </Box>

      <video
        ref={videoRef}
        muted
        playsInline
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: "none",
        }}
      />

      <SessionStatus
        phase={session.phase}
        mode={selectedMode}
        savedCount={session.savedCount}
        lastAck={session.lastAck}
        error={session.error}
        onDismissError={session.dismissError}
      />

      <Box>
        <Button
          variant="outlined"
          onClick={handleGetLastRecord}
          disabled={!canGetLastRecord}
          startIcon={
            lastRecord.loading ? <CircularProgress size={16} color="inherit" /> : undefined
          }
        >
          Get Last Record
        </Button>

        {lastRecord.error !== null && (
          <Alert severity="error" onClose={lastRecord.dismissError} sx={{ mt: 2 }}>
            {lastRecord.error}
          </Alert>
        )}

        <LastRecordPanel record={lastRecord.record} />
      </Box>
    </Stack>
  );
}
