import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";

const parseJSONOr = (value, fallback) => {
  if (value == null) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch (e) {
    return fallback;
  }
};

const toIntegerOrNull = (v) => {
  if (v == null) return null;
  // acepta string o number
  const n =
    typeof v === "number" ? v : parseInt(String(v).replace(/\D/g, ""), 10);
  return Number.isNaN(n) ? null : n;
};

// ── FIX: FormData siempre manda strings. Antes se hacía
// `const stocks = data.get("stock") || datos.stock` y se pasaba tal cual al
// RPC. Cuando el switch estaba en `false`, `data.get("stock")` devolvía el
// STRING "false", que es truthy en JS (`"false" || x` nunca cae al fallback,
// y si el RPC espera boolean, "false" como texto probablemente se guarda
// como truthy). Este helper normaliza cualquier variante ("true"/"false",
// "1"/"0", boolean real, undefined) a un boolean real antes de mandarlo.
const toBooleanOrDefault = (v, fallback = false) => {
  if (v == null) return fallback;
  if (typeof v === "boolean") return v;
  const s = String(v).trim().toLowerCase();
  if (s === "true" || s === "1" || s === "on") return true;
  if (s === "false" || s === "0" || s === "off" || s === "") return false;
  return fallback;
};

async function getAuthenticatedSupabase() {
  const { supabase } = await requireRouteUser();
  return supabase;
}

export async function GET() {
  try {
    const supabase = await getAuthenticatedSupabase();
    const { data: tienda, error } = await supabase.from("stores").select("*");
    if (error)
      return NextResponse.json({ message: error.message }, { status: 500 });

    const a = (tienda || []).map((obj) => {
      return {
        ...obj,
        UUID: obj.id_uuid ?? obj.UUID,
        sitioweb: obj.slug ?? obj.sitioweb,
        Editor: obj.editor_id ?? obj.Editor,
        plan: obj.plan_id ?? obj.plan,
        plan_vence: obj.plan_expires_at ?? obj.plan_vence,
        stocks: obj.stock_enabled ?? obj.stocks,
        envios: parseJSONOr(obj.shipping_config ?? obj.envios, null),
        categoria: parseJSONOr(obj.categoria, null),
        comentario: parseJSONOr(obj.comentario, null),
      };
    });

    const response = NextResponse.json(a);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return NextResponse.json(
      { message: error.message || "Error" },
      { status: 500 },
    );
  }
}

const datos = {
  name: "",
  sitioweb: "",
  urlPoster: "",
  parrrafo: "",
  Editor: "",
  insta: "https://www.instagram.com/",
  domicilio: true,
  variable: "t",
  envios: "[]",
  municipality: "",
  stock: false, // ← FIX: agregado default explícito (antes no existía en `datos`)
  tipo: "",
  login: true,
  active: true,
};

export async function POST(request) {
  try {
    const { supabase, user } = await requireRouteUser();
    const { data: account, error: accountError } = await supabase
      .from("user")
      .select("owner_aproved")
      .eq("id", user.id)
      .maybeSingle();

    if (accountError) {
      return NextResponse.json(
        { message: accountError.message },
        { status: 500 },
      );
    }
    if (account?.owner_aproved !== true) {
      return NextResponse.json(
        {
          message:
            "La creación de la tienda requiere aprobación del propietario.",
        },
        { status: 403 },
      );
    }

    const data = await request.formData();

    const name = data.get("name") || datos.name;
    const country = data.get("country") || datos.country; // ISO code del país
    const region = data.get("region_code") || datos.region_code; // ISO code (regions.region_code)
    const municipality = data.get("municipality") || datos.municipality; // nombre libre
    const editor = data.get("user") || datos.Editor;
    const email = data.get("email") || datos.email || "";

    // ── FIX: antes `stocks` quedaba como string "true"/"false" (truthy
    // siempre) porque FormData no tipa. Ahora se normaliza a boolean real.
    const stocks = toBooleanOrDefault(data.get("stock"), datos.stock);

    const rawCell = data.get("cell");
    const cell = toIntegerOrNull(rawCell);

    const enviosInput = data.get("envios") || datos.envios;
    const rawTrialRequested = data.get("trial_requested");
    if (
      rawTrialRequested !== null &&
      rawTrialRequested !== "true" &&
      rawTrialRequested !== "false"
    ) {
      return NextResponse.json(
        { message: "La solicitud de prueba gratuita no es válida." },
        { status: 400 },
      );
    }
    const trialRequested = rawTrialRequested === "true";

    const payload = {
      _name: name,
      _country: country,
      _region: region,
      _municipio: municipality,
      _editor: editor,
      _email: email,
      _stocks: stocks,
      _cell: cell,
      _urlposter: datos.urlPoster,
      _parrrafo: data.get("parrrafo") || datos.parrrafo,
      _domicilio: datos.domicilio,
      _envios: parseJSONOr(enviosInput, []),
      _tipo: data.get("tipo") || datos.tipo,
      _login: datos.login,
      _active: datos.active,
      _trial_requested: trialRequested,
      _owner_request_id: null,
    };

    const { data: tienda, error } = await supabase
      .rpc("create_sitio", payload)
      .single();

    if (error) {
      console.error("RPC create_sitio error:", error);
      return NextResponse.json(
        { message: error.message, detail: error },
        {
          status: error.message?.includes("ya fue solicitada") ? 409 : 400,
        },
      );
    }
    const { error: errorMoneda } = await supabase.from("monedas").insert({
      nombre: data.get("moneda_default"),
      valor: 1,
      defecto: true,
      ui_store: tienda.UUID,
    });
    if (errorMoneda) {
      console.error("Error al crear la moneda:", errorMoneda);
      return NextResponse.json(
        { message: errorMoneda.message, detail: errorMoneda },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { message: "Tienda creada", tienda },
      { status: 201 },
    );
  } catch (err) {
    console.error("Unexpected error:", err);
    return NextResponse.json(
      { message: "Error inesperado o no autenticado", detail: String(err) },
      { status: 500 },
    );
  }
}
