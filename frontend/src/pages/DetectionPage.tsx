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
import { monoFontFamily, palette } from "../theme";

const DEFAULT_FRAMES_PER_CHUNK = 120;
const MIN_FRAMES = 1;
const MAX_FRAMES = 3600;

const CORNERS = [
  { top: 10, left: 10, borderTop: true, borderLeft: true },
  { top: 10, right: 10, borderTop: true, borderRight: true },
  { bottom: 10, left: 10, borderBottom: true, borderLeft: true },
  { bottom: 10, right: 10, borderBottom: true, borderRight: true },
] as const;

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

function CornerMarks() {
  return (
    <Box aria-hidden="true" sx={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {CORNERS.map((corner, index) => (
        <Box
          key={index}
          sx={{
            position: "absolute",
            width: 14,
            height: 14,
            top: "top" in corner ? corner.top : undefined,
            left: "left" in corner ? corner.left : undefined,
            right: "right" in corner ? corner.right : undefined,
            bottom: "bottom" in corner ? corner.bottom : undefined,
            borderStyle: "solid",
            borderColor: "rgba(241, 237, 228, 0.4)",
            borderTopWidth: "borderTop" in corner ? 1 : 0,
            borderLeftWidth: "borderLeft" in corner ? 1 : 0,
            borderRightWidth: "borderRight" in corner ? 1 : 0,
            borderBottomWidth: "borderBottom" in corner ? 1 : 0,
          }}
        />
      ))}
    </Box>
  );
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
    <Stack spacing={{ xs: 3, md: 4 }}>
      <Typography variant="h3" component="h1" sx={{ fontSize: { xs: "2rem", md: "2.5rem" } }}>
        Detection
      </Typography>

      <Box
        sx={{
          display: "grid",
          gap: 3,
          gridTemplateColumns: { xs: "1fr", md: "minmax(0, 5fr) minmax(0, 7fr)" },
          alignItems: "start",
        }}
      >
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack spacing={2.5}>
            <Box>
              <Typography
                component="h2"
                sx={{ fontSize: "0.8125rem", fontWeight: 500, color: "text.secondary", mb: 1 }}
              >
                Mode
              </Typography>
              <ModeSelector
                selectedMode={selectedMode}
                disabled={isSessionActive}
                onSelect={handleSelectMode}
              />
            </Box>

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
                sx={{ maxWidth: 320 }}
                slotProps={{
                  htmlInput: { min: MIN_FRAMES, max: MAX_FRAMES, step: 1 },
                }}
              />
            )}

            {selectedMode === "detection" && modelStatus === "loading" && (
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                <CircularProgress size={16} thickness={5} />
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

            <Box>
              {!isSessionActive && (
                <Button
                  variant="contained"
                  size="large"
                  onClick={handleStart}
                  disabled={!canStart}
                  sx={{ minWidth: 132 }}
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
                  sx={{ minWidth: 132 }}
                >
                  End
                </Button>
              )}
            </Box>
          </Stack>
        </Paper>

        <Stack spacing={2}>
          <Box>
            <Box
              sx={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                mb: 1,
              }}
            >
              <Typography component="h2" sx={{ fontSize: "0.8125rem", color: "text.secondary" }}>
                Preview
              </Typography>
              <Typography
                aria-hidden="true"
                sx={{
                  fontFamily: monoFontFamily,
                  fontSize: "0.6875rem",
                  color: isSessionActive ? palette.ink : "text.secondary",
                }}
              >
                {isSessionActive ? "live" : "standby"}
              </Typography>
            </Box>

            <Box
              sx={{
                position: "relative",
                width: "100%",
                aspectRatio: "16 / 9",
                backgroundColor: "#0c0c0b",
                border: `1px solid ${palette.line}`,
                borderRadius: 1,
                overflow: "hidden",
              }}
            >
              <canvas
                ref={canvasRef}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                aria-label="Camera preview"
                style={{
                  display: isSessionActive ? "block" : "none",
                  width: "100%",
                  height: "100%",
                }}
              />

              {!isSessionActive && (
                <Box
                  sx={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 0.75,
                    px: 3,
                    textAlign: "center",
                  }}
                >
                  <Typography
                    sx={{
                      fontFamily: monoFontFamily,
                      fontSize: "0.75rem",
                      color: "rgba(241, 237, 228, 0.5)",
                    }}
                  >
                    Camera off
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "34ch" }}>
                    Choose a mode and press Start to open the camera preview.
                  </Typography>
                </Box>
              )}

              <CornerMarks />
            </Box>
          </Box>

          <SessionStatus
            phase={session.phase}
            mode={selectedMode}
            savedCount={session.savedCount}
            lastAck={session.lastAck}
            error={session.error}
            onDismissError={session.dismissError}
          />
        </Stack>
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

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
          }}
        >
          <Typography component="h2" sx={{ fontSize: "1.0625rem", fontWeight: 600 }}>
            Last saved record
          </Typography>
          <Button
            variant="outlined"
            onClick={handleGetLastRecord}
            disabled={!canGetLastRecord}
            startIcon={
              lastRecord.loading ? (
                <CircularProgress size={14} color="inherit" thickness={5} />
              ) : undefined
            }
          >
            Get Last Record
          </Button>
        </Box>

        {lastRecord.error !== null && (
          <Alert severity="error" onClose={lastRecord.dismissError} sx={{ mt: 2 }}>
            {lastRecord.error}
          </Alert>
        )}

        <LastRecordPanel record={lastRecord.record} />
      </Paper>
    </Stack>
  );
}
