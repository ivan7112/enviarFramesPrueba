import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { GestureRecognizer } from "@mediapipe/tasks-vision";
import type { AckMessage, SessionMode } from "../types/backend";
import { MonitoringSession } from "../lib/monitoringSession";
import type { SessionPhase, SessionSnapshot } from "../lib/monitoringSession";

const INITIAL_SNAPSHOT: SessionSnapshot = {
  phase: "idle",
  savedCount: 0,
  lastAck: null,
};

interface UseMonitoringSessionOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}

export interface MonitoringSessionControls {
  phase: SessionPhase;
  savedCount: number;
  lastAck: AckMessage | null;
  error: string | null;
  startSession: (
    mode: SessionMode,
    framesPerChunk: number,
    recognizer: GestureRecognizer | null,
  ) => void;
  endSession: () => void;
  dismissError: () => void;
}

export function useMonitoringSession({
  videoRef,
  canvasRef,
}: UseMonitoringSessionOptions): MonitoringSessionControls {
  const [snapshot, setSnapshot] = useState<SessionSnapshot>(INITIAL_SNAPSHOT);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<MonitoringSession | null>(null);

  const startSession = useCallback(
    (mode: SessionMode, framesPerChunk: number, recognizer: GestureRecognizer | null) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video === null || canvas === null) {
        setError("The camera preview is not available.");
        return;
      }

      sessionRef.current?.dispose();
      setError(null);

      const session = new MonitoringSession({
        mode,
        framesPerChunk,
        video,
        canvas,
        recognizer,
        onStateChange: (next) => setSnapshot(next),
        onError: (message) => setError(message),
      });
      sessionRef.current = session;
      void session.start();
    },
    [videoRef, canvasRef],
  );

  const endSession = useCallback(() => {
    void sessionRef.current?.end();
  }, []);

  const dismissError = useCallback(() => setError(null), []);

  useEffect(
    () => () => {
      sessionRef.current?.dispose();
      sessionRef.current = null;
    },
    [],
  );

  return {
    phase: snapshot.phase,
    savedCount: snapshot.savedCount,
    lastAck: snapshot.lastAck,
    error,
    startSession,
    endSession,
    dismissError,
  };
}
