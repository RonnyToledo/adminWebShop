import NotificationsPage from "@/components/Chadcn-components/Notifications/Notifications";
import { getServerUser } from "@/lib/server-auth";

export const metadata = { title: "Notificaciones | RouAdmin", robots: { index: false, follow: false } };

export default async function Page() {
  const user = await getServerUser();
  return <NotificationsPage userId={user?.userId} />;
}
