import React from "react";
import { ThemeContext } from "@/context/useContext";
import { PedidosTable } from "@/components/Chadcn-components/Orders/pedidos-table";
import { fetchOrdersData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

export default async function Page() {
  const user = await getServerUser();
  const result = user?.userId
    ? await fetchOrdersData(user.userId)
    : { data: null, error: null };

  return (
    <PedidosTable
      ThemeContext={ThemeContext}
      initialData={result.data}
      initialError={result.error?.message ?? ""}
    />
  );
}
