const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function getRetryAfterSeconds(value) {
  if (!value) return null;
  if (/^\d+$/.test(value)) return Math.max(1, Number(value));
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? Math.max(1, Math.ceil((timestamp - Date.now()) / 1000))
    : null;
}

function providerError(response) {
  const error = new Error("RouAI Guide Gemini request failed.");
  error.status = response.status;
  error.retryAfter = getRetryAfterSeconds(response.headers.get("retry-after"));
  return error;
}

function headers(apiKey) {
  return { "Content-Type": "application/json", "x-goog-api-key": apiKey };
}

export async function requestGemini(apiKey, model, body, signal) {
  const response = await fetch(`${BASE}/${model}:generateContent`, {
    method: "POST",
    headers: headers(apiKey),
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw providerError(response);
  return response.json();
}

// Devuelve cada chunk JSON que emite Gemini por SSE.
export async function* streamGemini(apiKey, model, body, signal) {
  const response = await fetch(
    `${BASE}/${model}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: headers(apiKey),
      body: JSON.stringify(body),
      signal,
    },
  );
  if (!response.ok) throw providerError(response);

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value.replace(/\r\n/g, "\n");
    const events = buffer.split("\n\n");
    buffer = events.pop();
    for (const raw of events) {
      const line = raw.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      try {
        yield JSON.parse(line.slice(6));
      } catch {
        /* chunk incompleto o ruido: se ignora */
      }
    }
  }
}
