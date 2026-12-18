// Screenshot recognition helpers for Qwen vision models.
export function isMultimodalModel(model: string): boolean {
  return /^qwen(?:\d+(?:\.\d+)?)?-vl(?:-|$)/i.test(model);
}

export const VISION_SYSTEM_PROMPT =
  'You are a senior QA automation engineer. You are shown a screenshot of a web page. ' +
  'Output ONLY a complete, runnable Playwright test in TypeScript that exercises the ' +
  'primary user flow visible in the screenshot. Prefer stable selectors (role, ' +
  'data-test, label) over brittle CSS. No prose, no markdown fences.';

export const VISION_USER_PROMPT =
  'Generate a Playwright test for the page in this screenshot. Cover the main ' +
  'interactive flow you can see (forms, primary buttons, navigation).';

// Strip markdown code fences a model sometimes wraps around its output despite being
// told not to, so the result pane and any downstream runner get raw test source.
export function extractTestCode(raw: string): string {
  const text = (raw ?? '').trim();
  const fence = text.match(/```(?:[a-zA-Z]+)?\n([\s\S]*?)```/);
  if (fence) return fence[1].trim();
  return text;
}

// Normalize an uploaded value (raw base64 OR a `data:...;base64,...` URI) into both a
// clean base64 payload and a media type, for re-embedding as a data URI to the model.
export function decodeImageInput(input: string): { base64: string; mediaType: string } {
  let mediaType = 'image/png';
  let data = (input ?? '').trim();
  if (data.startsWith('data:')) {
    const comma = data.indexOf(',');
    const header = data.slice(5, comma); // between "data:" and ","
    const semi = header.indexOf(';');
    if (semi > 0) mediaType = header.slice(0, semi) || mediaType;
    data = data.slice(comma + 1);
  }
  return { base64: data, mediaType };
}

export function tokensPerSecond(outputTokens: number, elapsedMs: number): number {
  return Math.round((outputTokens / Math.max(elapsedMs / 1000, 0.001)) * 10) / 10;
}
