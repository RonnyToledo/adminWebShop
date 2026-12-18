import NotificationsPage from "@/components/Chadcn-components/Notifications/Notifications";
import { fetchNotificationsData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

export const metadata = { title: "Notificaciones | RouAdmin", robots: { index: false, follow: false } };

export default async function Page() {
  const user = await getServerUser();
  const result = user?.userId
    ? await fetchNotificationsData(user.userId)
    : { data: [], error: null };

  return (
    <NotificationsPage
      userId={user?.userId}
      initialNotifications={result.data ?? []}
      initialError={result.error?.message ?? ""}
    />
  );
}
