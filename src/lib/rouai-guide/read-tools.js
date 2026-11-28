export const READ_TOOLS = [
  {
    name: "search_products",
    description:
      "Busca productos del negocio por nombre. Úsala cuando el usuario mencione un producto concreto o pida encontrarlo.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Texto a buscar en el nombre" },
      },
      required: ["query"],
    },
  },
  {
    name: "list_low_stock",
    description:
      "Lista variantes con poco inventario. Solo tiene sentido si el negocio controla inventario.",
    parameters: {
      type: "OBJECT",
      properties: {
        threshold: {
          type: "INTEGER",
          description:
            "Máximo de unidades para considerarlo bajo (por defecto 5)",
        },
      },
    },
  },
  {
    name: "get_orders_summary",
    description:
      "Resumen de pedidos del negocio de los últimos días: cantidad por estado.",
    parameters: {
      type: "OBJECT",
      properties: {
        days: {
          type: "INTEGER",
          description: "Ventana en días, de 1 a 30 (por defecto 7)",
        },
      },
    },
  },
];

export const READ_TOOL_NAMES = new Set(READ_TOOLS.map((tool) => tool.name));

export const READ_TOOL_STATUS = {
  search_products: "Buscando en tu catálogo…",
  list_low_stock: "Revisando tu inventario…",
  get_orders_summary: "Revisando tus pedidos…",
};

const clampInt = (value, min, max, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export async function runReadTool(access, call) {
  const { supabase, store } = access;
  const args = call.args ?? {};

  if (call.name === "search_products") {
    const query = String(args.query ?? "")
      .replace(/[%,()\\]/g, " ")
      .trim()
      .slice(0, 80);
    if (!query) return { products: [] };
    const { data, error } = await supabase
      .from("products")
      .select("product_id, title, category_id")
      .eq("store_id", store.UUID)
      .ilike("title", `%${query}%`)
      .limit(10);
    if (error) return { error: "No se pudo buscar en el catálogo." };
    return { products: data ?? [] };
  }

  if (call.name === "list_low_stock") {
    if (store.stocks !== true) {
      return { error: "Este negocio no controla inventario físico." };
    }
    const threshold = clampInt(args.threshold, 0, 1000, 5);
    const { data: products, error: productsError } = await supabase
      .from("products")
      .select("product_id, title")
      .eq("store_id", store.UUID)
      .limit(500);
    if (productsError) return { error: "No se pudo leer el catálogo." };

    const titles = new Map((products ?? []).map((p) => [p.product_id, p.title]));
    if (!titles.size) return { items: [] };

    const { data: variants, error } = await supabase
      .from("product_variants")
      .select("product_id, label, stock")
      .in("product_id", [...titles.keys()])
      .lte("stock", threshold)
      .order("stock", { ascending: true })
      .limit(20);
    if (error) return { error: "No se pudo leer el inventario." };
    return {
      threshold,
      items: (variants ?? []).map((v) => ({
        product: titles.get(v.product_id),
        variant: v.label,
        stock: v.stock,
      })),
    };
  }

  if (call.name === "get_orders_summary") {
    const days = clampInt(args.days, 1, 30, 7);
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    // ADAPTA: nombre de tabla y columnas según tu esquema real de pedidos.
    const { data, error } = await supabase
      .from("orders")
      .select("status")
      .eq("store_id", store.UUID)
      .gte("created_at", since)
      .limit(1000);
    if (error) return { error: "No se pudieron leer los pedidos." };
    const byStatus = {};
    for (const order of data ?? []) {
      byStatus[order.status ?? "sin_estado"] =
        (byStatus[order.status ?? "sin_estado"] ?? 0) + 1;
    }
    return { days, total: data?.length ?? 0, byStatus };
  }

  return { error: "Herramienta no disponible." };
}
