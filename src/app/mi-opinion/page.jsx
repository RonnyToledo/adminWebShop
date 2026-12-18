import { redirect } from "next/navigation";
import PlatformReviewManager from "@/components/Chadcn-components/Auth/PlatformReviewManager";
import { getServerUser } from "@/lib/server-auth";
import { createServerSupabase } from "@/lib/supabase-server";

export const metadata = {
  title: "Mi opinión sobre RouMenu | RouAdmin",
  description: "Consulta y administra tu opinión personal sobre RouMenu.",
  robots: { index: false, follow: false },
};

export default async function PlatformReviewPage() {
  const userData = await getServerUser();
  if (!userData?.userId) {
    redirect("/login?next=%2Fmi-opinion");
  }

  const supabase = await createServerSupabase();
  const { data: review, error } = await supabase
    .from("platform_reviews")
    .select(
      "id, rating, would_recommend, headline, review_text, status, moderation_note, created_at, updated_at",
    )
    .eq("owner_user_id", userData.userId)
    .maybeSingle();

  if (error) {
    console.error("No se pudo cargar la opinión personal de RouMenu:", error);
  }

  return (
    <section
      aria-labelledby="platform-review-page-title"
      className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12"
    >
      <header className="mb-7 space-y-3">
        <h1
          id="platform-review-page-title"
          className="font-serif text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl"
        >
          Mi opinión sobre RouMenu
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
          Comparte tu experiencia con la plataforma. Tu opinión solo se hará
          pública después de ser aprobada.
        </p>
      </header>
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-900"
        >
          No se pudo cargar tu opinión. Actualiza la página para volver a
          intentarlo.
        </p>
      ) : (
        <PlatformReviewManager initialReview={review} />
      )}
    </section>
  );
}
