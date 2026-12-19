import EventsPage from "@/components/Chadcn-components/events-admin/EventsPage";
import { fetchEventsData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

export default async function page() {
  const user = await getServerUser();
  const result = user?.userId
    ? await fetchEventsData(user.userId)
    : { data: null };
  return <EventsPage initialData={result?.data} />;
}
