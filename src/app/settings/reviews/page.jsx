import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import ReviewsManager from "@/components/Chadcn-components/Reviews/ReviewsManager";
import { getServerUser } from "@/lib/server-auth";
import { createServerSupabase } from "@/lib/supabase-server";
import { getReviewStore, getReviewsEditAccess, listCommercialReviews } from "@/lib/reviews/queries";

export const metadata = {
  title: "Opiniones de la tienda | RouAdmin",
  description: "Modera las opiniones de tienda y producto, y responde a tus clientes.",
  robots: { index: false, follow: false },
};

export default async function ReviewsPage() {
  const user = await getServerUser();
  if (!user?.userId) redirect("/login?next=%2Fsettings%2Freviews");

  const supabase = await createServerSupabase();
  const store = await getReviewStore(supabase, user.userId);

  if (!store) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <section aria-labelledby="reviews-restricted-title" className="rounded-2xl border border-amber-200 bg-amber-50 p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <ShieldAlert aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-amber-700" />
            <div className="min-w-0">
              <h1 id="reviews-restricted-title" className="font-serif text-2xl font-semibold text-amber-950">Acceso restringido</h1>
              <p className="mt-2 text-sm leading-6 text-amber-900">La moderación de opiniones está reservada al propietario titular de la tienda. Si formas parte del equipo, pide al propietario que revise estas opiniones.</p>
              <Link href="/" className="mt-4 inline-flex min-h-10 items-center rounded-full bg-amber-900 px-4 text-sm font-medium text-white transition-colors hover:bg-amber-950">Volver al inicio</Link>
            </div>
          </div>
        </section>
      </main>
    );
  }

  let initialPage = { rows: [], total: 0, page: 1, pageSize: 10, totalPages: 1 };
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
    loadError = error?.message ?? "No se pudieron cargar las opiniones.";
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-1 pb-10">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Confianza</p>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Opiniones de clientes</h2>
        <p className="text-sm text-muted-foreground">Revisa, modera y responde las opiniones publicadas en tu tienda.</p>
      </header>
      {loadError ? <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">{loadError}</p> : <ReviewsManager initialPage={initialPage} canEdit={canEdit} planId={store.plan_id ?? null} />}
    </main>
  );
}
