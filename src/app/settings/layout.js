import { redirect } from "next/navigation";
import SettingsShell from "@/components/Chadcn-components/Settings/SettingsShell";
import { getServerUser } from "@/lib/server-auth";
import { createServerSupabase } from "@/lib/supabase-server";
import { resolveStoreAccess } from "@/lib/store-access";
import { can } from "@/lib/permissions";

export default async function SettingsLayout({ children }) {
  const user = await getServerUser();
  if (!user?.userId) redirect("/login?next=%2Fsettings");

  const supabase = await createServerSupabase();
  const access = await resolveStoreAccess(supabase, user.userId);

  if (access.error || access.needsSelection) redirect("/");
  if (!access.context) redirect("/welcome");
  if (!can(access.context.store_role, "settings")) redirect("/");

  return <SettingsShell>{children}</SettingsShell>;
}
