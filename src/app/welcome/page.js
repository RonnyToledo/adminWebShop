import React from "react";
import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/server-auth";
import { fetchStoreAccessData } from "@/lib/supabaseApi";
import WelcomeComponent from "@/components/Chadcn-components/Welcome/welcome-component";
import MembershipsComponent from "@/components/Chadcn-components/Welcome/memberships-component";
import { CrearClienteComponent } from "@/components/Chadcn-components/Welcome/crear-cliente";

const normalizePlanId = (value) => {
  const canonical =
    value === "basico" ? "starter" : value === "anual" ? "pro" : value;
  return ["trial", "starter", "growth", "pro", "business"].includes(canonical)
    ? canonical
    : null;
};

export default async function page({ searchParams }) {
  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "";
  const params = await searchParams;
  const userData = await getServerUser();
  if (!userData?.userId) {
    redirect("/login");
  }

  const { data } = await fetchStoreAccessData(userData.userId);
  const queryPlan = params?.plan;
  const savedPlan = userData.user?.user_metadata?.requested_plan;
  const requestedPlan = normalizePlanId(savedPlan) ?? normalizePlanId(queryPlan);
  const requestedPeriod =
    userData.user?.user_metadata?.requested_billing_period ??
    params?.billing_period;
  const requestedBillingPeriod = requestedPlan
    ? requestedPlan === "trial"
      ? "trial"
      : requestedPeriod === "yearly" || queryPlan === "anual"
        ? "yearly"
        : "monthly"
    : null;

  const contexts = data?.contexts ?? [];
  const enabledContexts = contexts.filter((context) => context.access_enabled);

  // Cualquier contexto habilitado (propiedad o membresía activa) permite
  // entrar al panel. La selección de tienda se resuelve después; si hay
  // varias, el selector (o la puerta de selección) se encarga.
  if (enabledContexts.length > 0) {
    redirect("/");
  }

  if (data?.user?.owner_aproved === true) {
    let countries = [];
    try {
      const res = await fetch(`${base}/api/filter/country`);
      if (!res.ok) {
        throw new Error(`Error cargando países: HTTP ${res.status}`);
      }
      countries = await res.json();
      if (!Array.isArray(countries)) {
        throw new Error("La respuesta de países no tiene el formato esperado");
      }
    } catch (error) {
      console.error("[welcome] No se pudieron cargar los países:", error);
    }

    return (
      <CrearClienteComponent
        user={data?.user ?? null}
        countries={countries}
        requestedPlan={requestedPlan}
        requestedBillingPeriod={requestedBillingPeriod}
        planSaveError={params?.plan_save_error === "1"}
      />
    );
  }

  // Sin accesos habilitados: pueden quedar membresías inactivas como
  // historial. Se muestran, pero no conceden acceso.
  if (contexts.length > 0) {
    const memberships = contexts.map((context) => ({
      id: context.store_id,
      store_id: context.store_id,
      store_role: context.store_role,
      access_source: context.access_source,
      created_at: context.created_at,
      active: context.membership_active === true,
      access_enabled: context.access_enabled === true,
      store: { UUID: context.store_id, name: context.store_name },
    }));

    return (
      <MembershipsComponent
        user={data?.user ?? null}
        memberships={memberships}
      />
    );
  }

  // Mostrar bienvenida para usuarios sin tienda/team
  return (
    <WelcomeComponent
      user={data?.user ?? null}
      requestedPlan={requestedPlan}
      requestedBillingPeriod={requestedBillingPeriod}
      planSaveError={params?.plan_save_error === "1"}
    />
  );
}
