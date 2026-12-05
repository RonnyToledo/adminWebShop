import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import {
  escapeHtml,
  getResendClient,
  getResendFrom,
} from "../../../utils/resend";
import {
  getAuthorizedMarketingStore,
  getConfirmedBuyerMarketingEmails,
  getConfirmedMarketingEmails,
} from "@/lib/server/marketing";

export const runtime = "nodejs";
export const maxDuration = 60;

const BATCH_SIZE = 100;

function err(message, status = 400) {
  return NextResponse.json({ error: true, message }, { status });
}

export async function GET(request) {
  try {
    const { supabase, user } = await requireRouteUser();
    const storeId = new URL(request.url).searchParams.get("store_id");
    const access = await getAuthorizedMarketingStore(supabase, user, storeId);
    if (access.error) return err(access.error, access.status);

    const confirmedEmails = await getConfirmedMarketingEmails(
      supabase,
      storeId,
    );
    let confirmedBuyerSubscribers = null;
    let buyerAudienceError = null;
    try {
      confirmedBuyerSubscribers = (
        await getConfirmedBuyerMarketingEmails(
          supabase,
          storeId,
          confirmedEmails,
        )
      ).length;
    } catch (error) {
      console.error("[marketing] Could not load buyer audience:", error);
      buyerAudienceError =
        "No se pudo comprobar qué suscriptores tienen pedidos no cancelados.";
    }

    return NextResponse.json({
      confirmedSubscribers: confirmedEmails.length,
      confirmedBuyerSubscribers,
      buyerAudienceError,
      storeName: access.store.name,
    });
  } catch (error) {
    console.error("[marketing] Could not load subscriber count:", error);
    return err("No se pudo cargar el marketing por correo.", 500);
  }
}

export async function POST(request) {
  try {
    const { supabase, user } = await requireRouteUser();
    const body = await request.json();
    const storeId = String(body.store_id ?? "").trim();
    const audience = String(body.audience ?? "subscribers");
    const subject = String(body.subject ?? "")
      .replace(/[\r\n]/g, " ")
      .trim();
    const message = String(body.message ?? "").trim();

    if (!storeId || !subject || !message) {
      return err("Completa el asunto y el mensaje.");
    }
    if (!["subscribers", "buyers"].includes(audience)) {
      return err("El público seleccionado no es válido.");
    }
    if (subject.length > 120 || message.length > 10_000) {
      return err(
        "El asunto admite hasta 120 caracteres y el mensaje hasta 10 000.",
      );
    }

    const access = await getAuthorizedMarketingStore(supabase, user, storeId);
    if (access.error) return err(access.error, access.status);

    const { store } = access;
    if (!store.slug) {
      return err("La tienda no tiene un enlace público configurado.", 503);
    }

    let recipients;
    try {
      const confirmedEmails = await getConfirmedMarketingEmails(
        supabase,
        storeId,
      );
      recipients =
        audience === "buyers"
          ? await getConfirmedBuyerMarketingEmails(
              supabase,
              storeId,
              confirmedEmails,
            )
          : confirmedEmails;
    } catch (error) {
      console.error("[marketing] Could not load campaign audience:", error);
      return err("No se pudo verificar el público del correo.", 503);
    }

    if (!recipients.length) {
      return NextResponse.json({
        sent: 0,
        failed: 0,
        message:
          audience === "buyers"
            ? "Aún no hay compradores con una suscripción confirmada."
            : "Aún no hay suscriptores confirmados.",
      });
    }

    const secret = process.env.MARKETING_UNSUBSCRIBE_SECRET;
    if (!secret) {
      console.error(
        "[marketing] MARKETING_UNSUBSCRIBE_SECRET is not configured.",
      );
      return err(
        "Falta configurar la baja segura de correos de marketing.",
        503,
      );
    }

    let resend;
    try {
      resend = getResendClient();
      getResendFrom();
    } catch (error) {
      console.error("[marketing] Resend is not configured:", error);
      return err(
        String(error?.message ?? "Configura Resend en el servidor.").slice(
          0,
          300,
        ),
        503,
      );
    }

    const publicBaseUrl = (
      process.env.NEXT_PUBLIC_SITE_URL || "https://roumenu.vercel.app"
    ).replace(/\/$/, "");
    const safeMessage = escapeHtml(message).replace(/\r\n?|\n/g, "<br>");
    const safeStoreName = escapeHtml(store.name || "la tienda");
    let sent = 0;
    let failed = 0;
    let firstFailure = null;
    let failureStatus = 502;

    for (let offset = 0; offset < recipients.length; offset += BATCH_SIZE) {
      const batch = recipients
        .slice(offset, offset + BATCH_SIZE)
        .map((normalizedEmail) => {
          const token = createHmac("sha256", secret)
            .update(`${storeId}:${normalizedEmail}`)
            .digest("base64url");
          const unsubscribeUrl = new URL(
            "/api/marketing/unsubscribe",
            publicBaseUrl,
          );
          unsubscribeUrl.searchParams.set("shop", store.slug);
          unsubscribeUrl.searchParams.set("token", token);
          const safeUnsubscribeUrl = escapeHtml(unsubscribeUrl.toString());

          return {
            from: getResendFrom(),
            to: [normalizedEmail],
            subject,
            html: `
              <div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033">
                <p>Un mensaje de <strong>${safeStoreName}</strong></p>
                <p>${safeMessage}</p>
                <hr style="border:0;border-top:1px solid #e5e7eb;margin:24px 0" />
                <p style="font-size:12px;color:#64748b">Recibes este correo porque confirmaste que quieres recibir ofertas y novedades de ${safeStoreName}.</p>
                <p style="font-size:12px"><a href="${safeUnsubscribeUrl}">Cancelar suscripción</a></p>
              </div>
            `,
            text: `${message}\n\nRecibes este correo porque confirmaste que quieres recibir ofertas y novedades de ${store.name || "la tienda"}.\nCancelar suscripción: ${unsubscribeUrl}`,
            headers: {
              "List-Unsubscribe": `<${unsubscribeUrl.toString()}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          };
        });

      try {
        const { error } = await resend.batch.send(batch);
        if (error) {
          failed += batch.length;
          const errorMessage = String(
            error.message || "Resend rechazó el lote.",
          );
          firstFailure ??= errorMessage;
          if (errorMessage.includes("RESEND_API_KEY is not configured")) {
            failureStatus = 503;
          }
          console.error("[marketing] Resend batch failed:", error);
        } else {
          sent += batch.length;
        }
      } catch (error) {
        failed += batch.length;
        const errorMessage = String(
          error?.message || "No se pudo conectar con Resend.",
        );
        firstFailure ??= errorMessage;
        if (errorMessage.includes("RESEND_API_KEY is not configured")) {
          failureStatus = 503;
        }
        console.error("[marketing] Resend batch failed:", error);
      }
    }

    return NextResponse.json(
      {
        sent,
        failed,
        message:
          failed > 0
            ? `Se enviaron ${sent} correos; ${failed} no pudieron enviarse.`
            : `Correo enviado a ${sent} suscriptores.`,
        error: firstFailure
          ? `Resend: ${String(firstFailure)
              .replace(/[\r\n]/g, " ")
              .slice(0, 300)}`
          : null,
      },
      { status: failed > 0 ? failureStatus : 200 },
    );
  } catch (error) {
    console.error("[marketing] Campaign failed:", error);
    return err("No se pudo procesar la campaña.", 500);
  }
}
