import { EventForm } from "@/components/Chadcn-components/events-admin/event-form";
import { fetchEventsData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

export default async function NewEventPage() {
  const user = await getServerUser();
  const result = user?.userId ? await fetchEventsData(user.userId) : null;

  if (result?.error) {
    throw new Error(
      `No se pudieron cargar los eventos: ${result.error.message}`,
    );
  }

  return <EventForm />;
}
