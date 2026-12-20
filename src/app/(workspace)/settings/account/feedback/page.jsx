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
  if (!userData?.userId) redirect("/login?next=%2Fsettings%2Faccount%2Ffeedback");

  const supabase = await createServerSupabase();
  const { data: review, error } = await supabase
    .from("platform_reviews")
    .select(
      "id, rating, would_recommend, headline, review_text, status, moderation_note, created_at, updated_at",
    )
    .eq("owner_user_id", userData.userId)
    .maybeSingle();

  if (error)
    console.error("No se pudo cargar la opinión personal de RouMenu:", error);

  return (
    <section
      aria-labelledby="platform-review-page-title"
      className="mx-auto w-full max-w-3xl space-y-5 px-1 py-2"
    >
      <header className="space-y-2 hidden sm:block">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          Tu experiencia
        </p>
        <h2
          id="platform-review-page-title"
          className="text-2xl font-semibold tracking-tight text-foreground"
        >
          Mi opinión sobre RouMenu
        </h2>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          Comparte tu experiencia con la plataforma. Tu opinión solo se hará
          pública después de ser aprobada.
        </p>
      </header>
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive"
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
