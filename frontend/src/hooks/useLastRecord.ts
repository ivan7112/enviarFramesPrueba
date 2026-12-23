import { useCallback, useEffect, useRef, useState } from "react";
import type { SessionMode } from "../types/backend";
import { fetchLatestRecord } from "../lib/lastRecord";
import type { LastRecord } from "../lib/lastRecord";

export interface LastRecordControls {
  record: LastRecord | null;
  loading: boolean;
  error: string | null;
  load: (mode: SessionMode) => void;
  dismissError: () => void;
}

export function useLastRecord(): LastRecordControls {
  const [record, setRecord] = useState<LastRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  const load = useCallback((mode: SessionMode) => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setError(null);

    void fetchLatestRecord(mode)
      .then((nextRecord) => {
        if (!mountedRef.current || requestIdRef.current !== requestId) {
          return;
        }
        setRecord(nextRecord);
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (!mountedRef.current || requestIdRef.current !== requestId) {
          return;
        }
        setLoading(false);
        setError(
          loadError instanceof Error && loadError.message !== ""
            ? loadError.message
            : "Could not retrieve the last record.",
        );
      });
  }, []);

  const dismissError = useCallback(() => setError(null), []);

  return { record, loading, error, load, dismissError };
}
