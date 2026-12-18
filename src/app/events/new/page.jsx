import { EventForm } from "@/components/Chadcn-components/events-admin/event-form";
import { fetchEventsData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

function nextEventDates() {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(18, 0, 0, 0);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}

export default async function NewEventPage() {
  const user = await getServerUser();
  const result = user?.userId ? await fetchEventsData(user.userId) : null;

  if (result?.error) {
    throw new Error(
      `No se pudieron cargar los eventos: ${result.error.message}`,
    );
  }

  const dates = nextEventDates();

  return <EventForm defaultStart={dates.start} defaultEnd={dates.end} />;
}
