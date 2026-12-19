import { notFound } from "next/navigation";
import { EventForm } from "@/components/Chadcn-components/events-admin/event-form";
import { fetchEventsData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

export default async function EditEventPage({ params }) {
  const { id } = await params;
  const user = await getServerUser();
  if (!user?.userId) notFound();

  const result = await fetchEventsData(user.userId);
  if (result.error) {
    throw new Error(
      `No se pudieron cargar los eventos: ${result.error.message}`,
    );
  }

  const events = result.data?.store?.events ?? [];
  const event = events.find((entry) => String(entry.id) === String(id));
  if (!event) notFound();

  return <EventForm initialEvent={event} />;
}
