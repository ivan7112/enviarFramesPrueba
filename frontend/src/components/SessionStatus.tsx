import { Alert, Box, Paper, Typography } from "@mui/material";
import type { AckMessage, SessionMode } from "../types/backend";
import type { SessionPhase } from "../lib/monitoringSession";
import { formatReceivedAt } from "../lib/lastRecord";

interface SessionStatusProps {
  phase: SessionPhase;
  mode: SessionMode | null;
  savedCount: number;
  lastAck: AckMessage | null;
  error: string | null;
  onDismissError: () => void;
}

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

export function SessionStatus({
  phase,
  mode,
  savedCount,
  lastAck,
  error,
  onDismissError,
}: SessionStatusProps) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }}>
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
        }}
      >
        <Box>
          <Typography variant="overline" color="text.secondary">
            Status
          </Typography>
          <Typography variant="body1">{getPhaseLabel(phase, mode)}</Typography>
        </Box>
        <Box>
          <Typography variant="overline" color="text.secondary">
            Saved items
          </Typography>
          <Typography variant="body1">{savedCount}</Typography>
        </Box>
        <Box>
          <Typography variant="overline" color="text.secondary">
            Last saved
          </Typography>
          {lastAck !== null ? (
            <>
              <Typography variant="body1">{formatReceivedAt(lastAck.receivedAt)}</Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", fontFamily: "monospace", overflowWrap: "anywhere" }}
              >
                ID: {lastAck.id}
              </Typography>
            </>
          ) : (
            <Typography variant="body1">—</Typography>
          )}
        </Box>
      </Box>

      {error !== null && (
        <Alert severity="error" onClose={onDismissError} sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}
    </Paper>
  );
}
