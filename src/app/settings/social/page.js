import React from "react";
import SocialContactPage from "@/components/Chadcn-components/Social/Social-Contact";
import { fetchSocialData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";

export const metadata = { title: "Redes y contacto | RouAdmin", robots: { index: false, follow: false } };

export default async function Page() {
  const user = await getServerUser();
  const result = user?.userId ? await fetchSocialData(user.userId) : { data: null };
  return <SocialContactPage initialData={result.data} />;
}
