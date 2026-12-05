import { NextResponse } from "next/server";
import { getAuthorizedMarketingStore } from "@/lib/server/marketing";
import {
  isSuppressedMarketingEmail,
  normalizeMarketingEmail,
} from "@/lib/marketing-policy";
import {
  escapeHtml,
  getResendFrom,
  isResendSandboxMode,
  ResendConfigurationError,
  sendResendEmail,
} from "../../../../utils/resend";
import { requireRouteUser } from "@/lib/route-handler-auth";

export const runtime = "nodejs";

function err(message, status = 400) {
  return NextResponse.json({ error: true, message }, { status });
}

export async function POST(request) {
  let auth;
  try {
    auth = await requireRouteUser();
  } catch {
    return err("Inicia sesión para enviar una prueba.", 401);
  }

  const { supabase, user } = auth;
  let body;
  try {
    body = await request.json();
  } catch {
    return err("No se pudo leer la solicitud.");
  }

  const storeId = String(body?.store_id ?? "").trim();
  const subject = String(body?.subject ?? "")
    .replace(/[\r\n]/g, " ")
    .trim();
  const message = String(body?.message ?? "").trim();
  const sandbox = isResendSandboxMode();
  const accountEmail = normalizeMarketingEmail(user.email);
  const recipient = sandbox ? "delivered+rouadmin@resend.dev" : accountEmail;

  if (!storeId || !subject || !message) {
    return err("Completa el asunto y el mensaje antes de enviar la prueba.");
  }
  if (subject.length > 120 || message.length > 10_000) {
    return err(
      "El asunto admite hasta 120 caracteres y el mensaje hasta 10 000.",
    );
  }
  if (!recipient || (!sandbox && isSuppressedMarketingEmail(recipient))) {
    return err(
      "No se puede usar el correo de esta cuenta para la prueba.",
      403,
    );
  }

  let access;
  try {
    access = await getAuthorizedMarketingStore(supabase, user, storeId, {
      requireMarketing: false,
    });
  } catch (error) {
    console.error("[marketing/test] Could not verify store access:", error);
    return err("No se pudo verificar el acceso a la tienda.", 503);
  }
  if (access.error) return err(access.error, access.status);

  const safeStoreName = escapeHtml(access.store.name || "tu tienda");
  const safeMessage = escapeHtml(message).replace(/\r\n?|\n/g, "<br>");
  try {
    await sendResendEmail({
      to: [recipient],
      from: getResendFrom(),
      subject: `[Prueba RouMenu] ${subject}`.slice(0, 120),
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033">
          <p>Este es un correo de prueba de <strong>${safeStoreName}</strong>. No se envió a tus clientes.</p>
          <h2>${escapeHtml(subject)}</h2>
          <p>${safeMessage}</p>
        </div>
      `,
      text: `Correo de prueba de ${access.store.name || "tu tienda"}. No se envió a tus clientes.\n\n${subject}\n\n${message}`,
    });
  } catch (error) {
    console.error("[marketing/test] Resend could not send test email:", error);
    if (error instanceof ResendConfigurationError) {
      return err(error.message, 503);
    }
    const message = String(error?.message ?? "");
    if (message) {
      return err(`Resend rechazó el correo: ${message.slice(0, 300)}`, 502);
    }
    return err("No se pudo enviar la prueba por un error de Resend.", 502);
  }

  return NextResponse.json({
    sent: true,
    message: sandbox
      ? "Prueba simulada aceptada por Resend; no se envió a clientes."
      : "Correo de prueba enviado a tu cuenta.",
    sentTo: recipient,
  });
}
