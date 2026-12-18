import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import ReviewsManager from "@/components/Chadcn-components/Reviews/ReviewsManager";
import { getServerUser } from "@/lib/server-auth";
import { createServerSupabase } from "@/lib/supabase-server";
import {
  getReviewStore,
  getReviewsEditAccess,
  listCommercialReviews,
} from "@/lib/reviews/queries";

export const metadata = {
  title: "Opiniones | RouAdmin",
  description:
    "Modera las opiniones de tienda y producto, y responde a tus clientes.",
  robots: { index: false, follow: false },
};

export default async function ReviewsPage() {
  const user = await getServerUser();

  if (!user?.userId) {
    redirect("/login?next=%2Freviews");
  }

  const supabase = await createServerSupabase();
  const store = await getReviewStore(supabase, user.userId);

  if (!store) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <section
          aria-labelledby="reviews-restricted-title"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-6 sm:p-8"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              aria-hidden="true"
              className="mt-0.5 size-6 shrink-0 text-amber-700"
            />
            <div className="min-w-0">
              <h1
                id="reviews-restricted-title"
                className="font-serif text-2xl font-semibold text-amber-950"
              >
                Acceso restringido
              </h1>
              <p className="mt-2 text-sm leading-6 text-amber-900">
                La moderación de opiniones está reservada al propietario titular
                de la tienda. Si formas parte del equipo, pide al propietario
                que revise estas opiniones.
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex min-h-10 items-center rounded-full bg-amber-900 px-4 text-sm font-medium text-white transition-colors hover:bg-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 focus-visible:ring-offset-2"
              >
                Volver al inicio
              </Link>
            </div>
          </div>
        </section>
      </main>
    );
  }

  let initialPage = {
    rows: [],
    total: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1,
  };
  let canEdit = false;
  let loadError = null;

  try {
    [initialPage, canEdit] = await Promise.all([
      listCommercialReviews(supabase, store.id_uuid, {
        kind: "store",
        status: "pending",
        page: 1,
      }),
      getReviewsEditAccess(supabase, store),
    ]);
  } catch (error) {
    console.error("[reviews] No se pudieron cargar las opiniones:", error);
    loadError =
      "No se pudieron cargar las opiniones. Comprueba que la migración esté aplicada y actualiza la página.";
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-8 flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
          Moderación comercial
        </p>
        <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-slate-950 sm:text-4xl">
          Opiniones
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-600">
          Revisa, aprueba o rechaza las opiniones de {store.name || "tu tienda"}{" "}
          y de sus productos. Las opiniones nuevas permanecen pendientes hasta
          que las publiques.
        </p>
      </header>

      {loadError ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-900"
        >
          {loadError}
        </p>
      ) : (
        <ReviewsManager
          initialPage={initialPage}
          canEdit={canEdit}
          planId={store.plan_id ?? null}
        />
      )}
    </main>
  );
}
