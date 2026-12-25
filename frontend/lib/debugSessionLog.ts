/** Retired debug-session logger. Real crashes go through reportClientError. */
type DebugPayload = {
  hypothesisId?: string;
  location?: string;
  message?: string;
  data?: Record<string, unknown>;
  runId?: string;
};

export function debugSessionLog(_payload: DebugPayload): void {
  /* intentionally empty — do not beacon hydration or localhost ingest */
}
