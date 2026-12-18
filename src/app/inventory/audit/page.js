import InventoryAudit from "@/components/Chadcn-components/Inventory/InventoryAudit";

export const metadata = {
  title: "Auditoría de inventario | RouAdmin",
  description: "Compara las existencias físicas con el inventario del sistema.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <InventoryAudit />;
}
