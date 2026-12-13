/** "45 s", "12 min", "12 min 5 s", "1 h 3 min". */
export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds) || totalSeconds < 0) return "Not recorded";
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return m ? `${h} h ${m} min` : `${h} h`;
  if (m > 0) return sec ? `${m} min ${sec} s` : `${m} min`;
  return `${sec} s`;
}

/** A countdown clock: "9:05" or "1:02:09". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Date and time in the app's time zone (Ghana by default). */
export function formatDateTime(iso: string, timeZone = "Africa/Accra"): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(iso));
}

/** Percentages without needless decimals: 62.5 stays, 75.00 becomes 75. */
export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return "Not marked";
  return `${Math.round(value * 10) / 10}%`;
}

/** A date without the time, such as "13 Dec 2026". Accepts a timestamp or a plain YYYY-MM-DD date. */
export function formatDate(iso: string, timeZone = "Africa/Accra"): string {
  const plain = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const date = new Date(plain ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: plain ? "UTC" : timeZone }).format(date);
}
