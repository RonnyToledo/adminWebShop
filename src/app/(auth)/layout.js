import { headers } from "next/headers";
import MyProvider from "@/context/useContext";
import { getServerUser } from "@/lib/server-auth";

export default async function AuthLayout({ children }) {
  const [userData, requestHeaders] = await Promise.all([
    getServerUser(),
    headers(),
  ]);
  const userId = userData?.userId ?? null;
  const errorType = userData?.errorType ?? null;
  const isAddMode = (requestHeaders.get("x-search") ?? "").includes("add=true");

  return (
    <MyProvider
      key={userId ?? "guest"}
      user={userId}
      data={{}}
      sessionError={errorType}
      isAddMode={isAddMode}
    >
      {children}
    </MyProvider>
  );
}
