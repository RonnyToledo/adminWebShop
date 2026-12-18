import "server-only";

import { requireStoreAccess } from "@/lib/store-membership";
import {
  filterConfirmedBuyerEmails,
  filterConfirmedMarketingEmails,
} from "@/lib/marketing-policy";
import { getAdminClient } from "./supabase-admin";

const PAGE_SIZE = 1000;
const USER_BATCH_SIZE = 500;

async function storeHasPlanFeature(supabase, planId, featureKey) {
  if (!supabase || !planId) return false;

  const { data, error } = await supabase
    .from("plan_features")
    .select("enabled")
    .eq("plan_id", planId)
    .eq("feature_key", featureKey)
    .maybeSingle();

  // Los permisos de plan se verifican en Supabase; si no se pueden leer, no se conceden.
  return !error && data?.enabled === true;
}

export async function getAuthorizedMarketingStore(
  supabase,
  user,
  storeId,
  { requireMarketing = true } = {},
) {
  if (!storeId) return { error: "store_id requerido.", status: 400 };

  const access = await requireStoreAccess(
    supabase,
    user.id,
    storeId,
    "write",
  );
  if (!access.granted) {
    return { error: access.message, status: access.status };
  }
  if (!["owner", "admin"].includes(access.membership?.[storeId])) {
    return {
      error: "Solo owner o admin pueden gestionar el marketing por correo.",
      status: 403,
    };
  }

  const { data: store, error } = await supabase
    .from("stores")
    .select("id_uuid, slug, name, marketing, plan_id, plan_expires_at, active")
    .eq("id_uuid", storeId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!store) return { error: "Tienda no encontrada.", status: 404 };
  if (store.active === false) {
    return { error: "La tienda no está activa.", status: 403 };
  }

  if (requireMarketing) {
    const hasTransactionalEmail = await storeHasPlanFeature(
      supabase,
      store.plan_id,
      "transactional_email",
    );
    if (!store.marketing || !hasTransactionalEmail) {
      return {
        error:
          "El marketing por correo requiere un plan activo con marketing habilitado.",
        status: 403,
      };
    }
    if (store.plan_expires_at) {
      const expiresAt = Date.parse(store.plan_expires_at);
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        return { error: "El plan de la tienda está vencido.", status: 403 };
      }
    }
  }

  return { store };
}

export async function getConfirmedMarketingEmails(supabase, storeId) {
  const emails = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("store_marketing_subscribers")
      .select("email")
      .eq("store_id", storeId)
      .eq("status", "confirmed")
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(error.message);
    emails.push(...(data ?? []).map(({ email }) => email));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return filterConfirmedMarketingEmails(emails);
}

export async function getConfirmedBuyerMarketingEmails(
  supabase,
  storeId,
  confirmedEmails,
) {
  const buyerIds = new Set();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("orders")
      .select("buyer_user_id")
      .eq("store_id", storeId)
      .eq("event_type", "compra")
      .neq("status", "cancelled")
      .not("buyer_user_id", "is", null)
      .order("created_at", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(error.message);
    for (const { buyer_user_id: buyerId } of data ?? []) {
      if (buyerId) buyerIds.add(buyerId);
    }
    if (!data || data.length < PAGE_SIZE) break;
  }

  if (!buyerIds.size) return [];

  const buyerEmails = [];
  const ids = [...buyerIds];
  const adminClient = getAdminClient();
  for (let offset = 0; offset < ids.length; offset += USER_BATCH_SIZE) {
    const { data, error } = await adminClient
      .from("user")
      .select("email")
      .in("id", ids.slice(offset, offset + USER_BATCH_SIZE));

    if (error) throw new Error(error.message);
    buyerEmails.push(...(data ?? []).map(({ email }) => email));
  }

  return filterConfirmedBuyerEmails(confirmedEmails, buyerEmails);
}
