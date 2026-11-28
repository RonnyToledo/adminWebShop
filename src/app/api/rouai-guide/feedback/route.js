import { NextResponse } from "next/server";
import {
  getRouAIGuideAccess,
  validateSameOrigin,
} from "@/lib/rouai-guide/server";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { error: "Origen no permitido." },
      { status: 403 },
    );
  }
  const access = await getRouAIGuideAccess();
  if (access.response) return access.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }
  const { messageId, value } = body ?? {};
  if (typeof messageId !== "string" || !UUID.test(messageId)) {
    return NextResponse.json({ error: "Mensaje inválido." }, { status: 400 });
  }
  if (![null, "up", "down"].includes(value)) {
    return NextResponse.json({ error: "Valor inválido." }, { status: 400 });
  }

  const { data: message, error } = await access.supabase
    .from("rouai_guide_messages")
    .select("id, conversation_id, metadata")
    .eq("id", messageId)
    .eq("role", "assistant")
    .maybeSingle();
  if (error || !message) {
    return NextResponse.json(
      { error: "No se encontró el mensaje." },
      { status: 404 },
    );
  }

  // Propiedad: la conversación debe ser de este usuario y negocio.
  const { data: conversation } = await access.supabase
    .from("rouai_guide_conversations")
    .select("id")
    .eq("id", message.conversation_id)
    .eq("user_id", access.user.id)
    .eq("store_id", access.store.UUID)
    .maybeSingle();
  if (!conversation) {
    return NextResponse.json(
      { error: "No se encontró el mensaje." },
      { status: 404 },
    );
  }

  const metadata = { ...(message.metadata ?? {}) };
  if (value) metadata.feedback = value;
  else delete metadata.feedback;

  const { error: updateError } = await access.supabase
    .from("rouai_guide_messages")
    .update({ metadata })
    .eq("id", messageId);
  if (updateError) {
    console.error("RouAI Guide feedback could not be saved:", updateError);
    return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
