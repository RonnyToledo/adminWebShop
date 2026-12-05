import { Resend } from "resend";

export class ResendConfigurationError extends Error {
  constructor() {
    super("RESEND_API_KEY no está configurado en el servidor.");
    this.name = "ResendConfigurationError";
  }
}

const SHARED_RESEND_FROM = "RouMenu <onboarding@resend.dev>";

export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => {
    const escapes = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return escapes[character];
  });
}

export function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new ResendConfigurationError();
  }
  return new Resend(apiKey);
}

export function getResendFrom() {
  return SHARED_RESEND_FROM;
}

export function isResendSandboxMode() {
  return /@resend\.dev(?:>|$)/i.test(getResendFrom());
}

export function getResendErrorMessage(error, fallback) {
  const message =
    error instanceof ResendConfigurationError
      ? error.message
      : error instanceof Error
        ? error.message
        : "";
  return message ? message.replace(/[\r\n]/g, " ").slice(0, 300) : fallback;
}

export function getAdminBaseUrl() {
  return (
    process.env.NEXT_PUBLIC_DEPLOYMENT || "https://rouadmin.vercel.app"
  ).replace(/\/$/, "");
}

function safeSubject(value) {
  return String(value).replace(/[\r\n]/g, " ").slice(0, 120);
}

export async function sendResendEmail(payload) {
  const { data, error } = await getResendClient().emails.send({
    from: getResendFrom(),
    ...payload,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function sendInviteEmail({ to, storeName, role }) {
  const invitationUrl = `${getAdminBaseUrl()}/team/invitations`;

  return sendResendEmail({
    to,
    subject: safeSubject(`Te invitaron a unirte a ${storeName}`),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033">
        <h2>Invitación a colaborar</h2>
        <p>Te invitaron a la tienda <strong>${escapeHtml(storeName)}</strong> como <strong>${escapeHtml(role)}</strong>.</p>
        <p><a href="${escapeHtml(invitationUrl)}" style="display:inline-block;padding:10px 16px;background:#111827;color:#fff;text-decoration:none;border-radius:8px">Ver invitación</a></p>
        <p>También puedes aceptar o rechazarla desde RouAdmin.</p>
      </div>
    `,
  });
}

export async function sendOwnerRequestDecisionEmail({
  to,
  storeName,
  approved,
  rejectionReason,
}) {
  const decision = approved ? "aprobada" : "rechazada";
  const detail = approved
    ? "Ya puedes entrar a RouAdmin y comenzar a configurar tu tienda."
    : `Motivo: ${escapeHtml(rejectionReason || "No especificado")}`;
  const action = approved
    ? `<p><a href="${escapeHtml(`${getAdminBaseUrl()}/welcome`)}" style="display:inline-block;padding:10px 16px;background:#111827;color:#fff;text-decoration:none;border-radius:8px">Abrir RouAdmin</a></p>`
    : "";

  return sendResendEmail({
    to,
    subject: safeSubject(`Tu solicitud para crear ${storeName} fue ${decision}`),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033">
        <h2>Actualización de tu solicitud</h2>
        <p>Tu solicitud para crear <strong>${escapeHtml(storeName)}</strong> fue ${decision}.</p>
        <p>${detail}</p>
        ${action}
      </div>
    `,
  });
}

export async function sendOwnerAccessDecisionEmail({
  to,
  storeName,
  approved,
}) {
  const decision = approved ? "aprobado" : "no aprobado";
  const action = approved
    ? `<p><a href="${escapeHtml(`${getAdminBaseUrl()}/welcome`)}" style="display:inline-block;padding:10px 16px;background:#111827;color:#fff;text-decoration:none;border-radius:8px">Abrir RouAdmin</a></p>`
    : "";

  return sendResendEmail({
    to,
    subject: safeSubject(
      approved
        ? `Acceso de owner aprobado para ${storeName}`
        : `Actualización sobre tu acceso de owner a ${storeName}`,
    ),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033">
        <h2>Actualización de acceso</h2>
        <p>Tu acceso como owner de <strong>${escapeHtml(storeName)}</strong> fue ${decision}.</p>
        ${action}
      </div>
    `,
  });
}
