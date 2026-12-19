import AuthVerificationResult from "@/components/Chadcn-components/Auth/AuthVerificationResult";
import { safeAuthRedirect } from "@/lib/auth/auth-utils";

export default async function AuthVerificationPage({ searchParams }) {
  const params = await searchParams;
  const flow = ["signup", "recovery", "oauth"].includes(params?.flow)
    ? params.flow
    : "signup";
  const status = params?.status === "success" ? "success" : "error";
  const reason = ["expired", "invalid"].includes(params?.reason)
    ? params.reason
    : "failed";
  const fallback = flow === "oauth" ? "/" : "/welcome";

  return (
    <AuthVerificationResult
      status={status}
      flow={flow}
      reason={reason}
      nextPath={safeAuthRedirect(params?.next, fallback)}
    />
  );
}
