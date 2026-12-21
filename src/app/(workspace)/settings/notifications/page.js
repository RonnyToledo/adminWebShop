import NotificationsPage from "@/components/Chadcn-components/Notifications/Notifications";
import { fetchNotificationsData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

export const metadata = { title: "Notificaciones | RouAdmin", robots: { index: false, follow: false } };

export default async function Page() {
  const user = await getServerUser();
  let result = { data: [], error: null };

  if (user?.userId) {
    try {
      result = await fetchNotificationsData(user.userId);
    } catch (error) {
      result = {
        data: [],
        error: error instanceof Error ? error : new Error("No se pudieron cargar las notificaciones."),
      };
    }
  }

  return (
    <NotificationsPage
      userId={user?.userId}
      initialNotifications={result.data ?? []}
      initialError={result.error?.message ?? ""}
    />
  );
}
