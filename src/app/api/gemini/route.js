// app/api/gemini/route.js
import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { requireRouteUser } from "@/lib/route-handler-auth";

const GEMINI_MODEL = "gemini-2.5-flash-lite";
const MAX_TEXT_LENGTH = 4000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 10; // por minuto por usuario
const requestLog = new Map();

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_PATH ?? "http://localhost:4001",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

function errorResponse(message, status) {
  return NextResponse.json({ error: message }, { status, headers: corsHeaders });
}

function rateLimit(userId) {
  const now = Date.now();
  const timestamps = requestLog.get(userId) ?? [];
  const recent = timestamps.filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    requestLog.set(userId, recent);
    return false;
  }
  recent.push(now);
  requestLog.set(userId, recent);
  return true;
}

function extractText(response) {
  if (!response || typeof response !== "object") return "";
  const r = response;
  return (
    r.text ?? r.output?.[0]?.content?.[0]?.text ?? JSON.stringify(response)
  );
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function POST(req) {
  if (!ai) return errorResponse("Missing GEMINI_API_KEY on server", 500);

  let user;
  try {
    ({ user } = await requireRouteUser());
  } catch {
    return errorResponse("No autenticado", 401);
  }

  if (!rateLimit(user.id)) {
    return errorResponse("Demasiadas solicitudes. Espera un momento.", 429);
  }

  if (!req.headers.get("content-type")?.includes("multipart/form-data")) {
    return errorResponse("Expected multipart/form-data", 415);
  }

  let text;
  try {
    const formData = await req.formData();
    const raw = formData.get("text");
    text = (typeof raw === "string" ? raw : String(raw ?? "")).trim();
  } catch {
    return errorResponse("Invalid form data", 400);
  }

  if (!text) return errorResponse("No text provided", 400);
  if (text.length > MAX_TEXT_LENGTH) {
    return errorResponse("El texto supera el máximo permitido (4000 caracteres).", 400);
  }

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: text,
    });

    return NextResponse.json(
      { result: extractText(response) },
      { status: 200, headers: corsHeaders },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[Gemini]", message);
    return errorResponse(message, 502);
  }
}
