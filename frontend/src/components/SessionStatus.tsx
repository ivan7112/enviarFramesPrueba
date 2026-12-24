import { keyframes } from "@emotion/react";
import { Alert, Box, Paper, Typography } from "@mui/material";
import type { ReactNode } from "react";
import type { AckMessage, SessionMode } from "../types/backend";
import type { SessionPhase } from "../lib/monitoringSession";
import { formatReceivedAt } from "../lib/lastRecord";
import { monoFontFamily, palette } from "../theme";

interface SessionStatusProps {
  phase: SessionPhase;
  mode: SessionMode | null;
  savedCount: number;
  lastAck: AckMessage | null;
  error: string | null;
  onDismissError: () => void;
}

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
`;

function getPhaseLabel(phase: SessionPhase, mode: SessionMode | null): string {
  switch (phase) {
    case "idle":
      return "Idle";
    case "starting":
      return "Starting camera and connection…";
    case "finishing":
      return "Finishing session…";
    case "active":
      if (mode === "video") {
        return "Recording video locally…";
      }
      if (mode === "stream") {
        return "Streaming clips…";
      }
      if (mode === "detection") {
        return "Detecting gestures…";
      }
      return "Active";
  }
}

function getIndicatorColor(phase: SessionPhase, mode: SessionMode | null): string {
  if (phase === "idle") {
    return palette.muted;
  }
  if (phase === "active") {
    return mode === "detection" ? palette.ok : palette.rec;
  }
  return palette.warn;
}

interface ReadoutProps {
  label: string;
  children: ReactNode;
}

function Readout({ label, children }: ReadoutProps) {
  return (
    <Box
      sx={{
        px: 2,
        py: 1.75,
        minWidth: 0,
        backgroundColor: "background.paper",
      }}
    >
      <Typography
        component="span"
        sx={{ display: "block", fontSize: "0.75rem", color: "text.secondary", mb: 0.5 }}
      >
        {label}
      </Typography>
      {children}
    </Box>
  );
}

export function SessionStatus({
  phase,
  mode,
  savedCount,
  lastAck,
  error,
  onDismissError,
}: SessionStatusProps) {
  const indicatorColor = getIndicatorColor(phase, mode);
  const isActive = phase !== "idle";

  return (
    <Paper variant="outlined" sx={{ overflow: "hidden" }}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
          gap: "1px",
          backgroundColor: palette.line,
        }}
      >
        <Readout label="Status">
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            <Box
              aria-hidden="true"
              sx={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                flexShrink: 0,
                backgroundColor: indicatorColor,
                animation: isActive ? `${pulse} 1.6s ease-in-out infinite` : "none",
              }}
            />
            <Typography sx={{ fontSize: "0.9375rem", lineHeight: 1.4 }}>
              {getPhaseLabel(phase, mode)}
            </Typography>
          </Box>
        </Readout>

        <Readout label="Saved items">
          <Typography
            sx={{
              fontFamily: monoFontFamily,
              fontSize: "1.25rem",
              fontWeight: 500,
              lineHeight: 1.2,
            }}
          >
            {savedCount}
          </Typography>
        </Readout>

        <Readout label="Last saved">
          {lastAck !== null ? (
            <>
              <Typography
                sx={{ fontFamily: monoFontFamily, fontSize: "0.875rem", lineHeight: 1.5 }}
              >
                {formatReceivedAt(lastAck.receivedAt)}
              </Typography>
              <Typography
                sx={{
                  fontFamily: monoFontFamily,
                  fontSize: "0.6875rem",
                  color: "text.secondary",
                  overflowWrap: "anywhere",
                  mt: 0.25,
                }}
              >
                ID: {lastAck.id}
              </Typography>
            </>
          ) : (
            <Typography sx={{ color: "text.secondary", fontSize: "0.9375rem" }}>—</Typography>
          )}
        </Readout>
      </Box>

      {error !== null && (
        <Box sx={{ px: 1.5, pb: 1.5 }}>
          <Alert severity="error" onClose={onDismissError}>
            {error}
          </Alert>
        </Box>
      )}
    </Paper>
  );
}
