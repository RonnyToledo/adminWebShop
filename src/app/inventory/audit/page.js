import InventoryAudit from "@/components/Chadcn-components/Inventory/InventoryAudit";
import { fetchInventoryAuditData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

export const metadata = {
  title: "Auditoría de inventario | RouAdmin",
  description: "Compara las existencias físicas con el inventario del sistema.",
  robots: { index: false, follow: false },
};

export default async function Page() {
  const user = await getServerUser();
  const result = user?.userId
    ? await fetchInventoryAuditData(user.userId)
    : { data: null, error: null };

  return (
    <InventoryAudit
      initialData={result.data}
      initialError={result.error?.message ?? ""}
    />
  );
}
