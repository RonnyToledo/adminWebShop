import EventsPage from "@/components/Chadcn-components/events-admin/EventsPage";
import { fetchEventsData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";
import PlanGuard from "@/components/Chadcn-components/Planes/PlanGuard";

export default async function page() {
  const user = await getServerUser();
  const result = user?.userId
    ? await fetchEventsData(user.userId)
    : { data: null };
  return <PlanGuard feature="events"><EventsPage initialData={result?.data} /></PlanGuard>;
}
