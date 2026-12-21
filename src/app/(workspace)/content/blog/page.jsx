import BlogPage from "@/components/Chadcn-components/blog-admin/BlogPage";
import React from "react";
import { fetchBlogData } from "@/lib/supabaseApi";
import { getServerUser } from "@/lib/server-auth";
import PlanGuard from "@/components/Chadcn-components/Planes/PlanGuard";

export default async function page() {
  const user = await getServerUser();
  const result = user?.userId
    ? await fetchBlogData(user.userId)
    : { data: null };
  return <PlanGuard feature="blog"><BlogPage initialData={result.data} /></PlanGuard>;
}
