const DEFAULT_API_URL = "http://127.0.0.1:3000";
const DEFAULT_WS_URL = "ws://127.0.0.1:3000";

function normalizeBaseUrl(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  const baseUrl = trimmed ? trimmed : fallback;
  return baseUrl.replace(/\/+$/, "");
}

export const API_URL = normalizeBaseUrl(import.meta.env.VITE_API_URL, DEFAULT_API_URL);
export const WS_URL = normalizeBaseUrl(import.meta.env.VITE_WS_URL, DEFAULT_WS_URL);
