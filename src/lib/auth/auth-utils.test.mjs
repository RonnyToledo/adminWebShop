import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAuthCallbackUrl,
  classifySignInError,
  isInvalidSessionError,
  isTransientAuthError,
  safeAuthRedirect,
} from "./auth-utils.js";

test("safeAuthRedirect accepts internal paths and allowlisted origins", () => {
  assert.equal(safeAuthRedirect("/welcome?plan=pro"), "/welcome?plan=pro");
  assert.equal(
    safeAuthRedirect("https://adminwebshop.vercel.app/account?tab=profile"),
    "/account?tab=profile",
  );
});

test("safeAuthRedirect rejects external and protocol-relative destinations", () => {
  assert.equal(safeAuthRedirect("https://attacker.example/"), "/");
  assert.equal(safeAuthRedirect("//attacker.example/"), "/");
  assert.equal(safeAuthRedirect("/\\attacker.example/"), "/");
});

test("buildAuthCallbackUrl restricts origin and sanitizes next", () => {
  const callback = new URL(
    buildAuthCallbackUrl(
      "https://attacker.example",
      "https://attacker.example",
      "signup",
    ),
  );

  assert.equal(callback.origin, "https://rouadmin.vercel.app");
  assert.equal(callback.pathname, "/auth/callback");
  assert.equal(callback.searchParams.get("next"), "/welcome");
  assert.equal(callback.searchParams.get("flow"), "signup");
});

test("classifySignInError distinguishes unconfirmed, disabled, and transient errors", () => {
  assert.equal(
    classifySignInError({ code: "email_not_confirmed" }),
    "EMAIL_NOT_CONFIRMED",
  );
  assert.equal(
    classifySignInError({ code: "user_banned" }),
    "ACCOUNT_DISABLED",
  );
  assert.equal(classifySignInError({ status: 503 }), "AUTH_TEMPORARY_ERROR");
  assert.equal(
    classifySignInError({ message: "Invalid login credentials" }),
    "BAD_CREDENTIALS",
  );
});

test("isTransientAuthError recognizes gateway failures and network errors", () => {
  assert.equal(isTransientAuthError({ status: 504 }), true);
  assert.equal(isTransientAuthError({ message: "Failed to fetch" }), true);
  assert.equal(isTransientAuthError({ status: 401 }), false);
});

test("refresh-token reuse and browser lock aborts remain transient", () => {
  const reuseError = { status: 400, code: "refresh_token_already_used" };
  assert.equal(isTransientAuthError(reuseError), true);
  assert.equal(isInvalidSessionError(reuseError), false);
  assert.equal(
    isInvalidSessionError({ status: 401, code: "refresh_token_already_used" }),
    false,
  );
  assert.equal(isTransientAuthError({ name: "AbortError" }), true);
  assert.equal(isTransientAuthError({ name: "LockAcquireTimeoutError" }), true);
});
