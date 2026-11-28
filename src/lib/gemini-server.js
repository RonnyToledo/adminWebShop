import { GoogleGenAI } from "@google/genai";

const GEMINI_MODEL = "gemini-2.5-flash-lite";
const MAX_TEXT_LENGTH = 12_000;

const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

function extractText(response) {
  if (!response || typeof response !== "object") return "";
  const r = response;
  return (
    r.text ?? r.output?.[0]?.content?.[0]?.text ?? JSON.stringify(response)
  );
}

/**
 * Llamada directa a Gemini desde el servidor.
 *
 * Antes los route handlers llamaban a /api/gemini por HTTP sin reenviar las
 * cookies de la sesión, así que `requireRouteUser` devolvía 401 y la
 * descripción generada desde `info_sections` nunca se guardaba.
 */
export async function askGemini(text, retries = 2, delayMs = 1500) {
  if (!ai) {
    throw new Error("Missing GEMINI_API_KEY on server");
  }

  const input = String(text ?? "").trim().slice(0, MAX_TEXT_LENGTH);
  if (!input) return "";

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: input,
      });
      return extractText(response).trim();
    } catch (error) {
      lastError = error;
      const status = error?.status ?? error?.code;
      const isRetryable = status === 502 || status === 503 || status === 429;
      if (attempt < retries && isRetryable) {
        await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }

  throw lastError ?? new Error("Gemini request failed");
}
