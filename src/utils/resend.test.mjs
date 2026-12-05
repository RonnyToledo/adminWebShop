import assert from "node:assert/strict";
import test from "node:test";
import {
  getResendFrom,
  isResendSandboxMode,
  sendResendEmail,
} from "./resend.js";

async function withEnvironment(values, callback) {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    await callback();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("the shared Resend sender is the default in production without a custom domain", async () => {
  await withEnvironment(
    {
      NODE_ENV: "production",
      RESEND_FROM_EMAIL: undefined,
    },
    () => {
      assert.equal(isResendSandboxMode(), true);
      assert.equal(getResendFrom(), "RouMenu <onboarding@resend.dev>");
    },
  );
});

test("a real recipient is sent to Resend with the shared sender", async () => {
  await withEnvironment(
    {
      NODE_ENV: "production",
      RESEND_API_KEY: "re_test_key",
      RESEND_FROM_EMAIL: "RouMenu <notificaciones@roumenu.com>",
    },
    async () => {
      const originalFetch = globalThis.fetch;
      let requestBody;
      globalThis.fetch = async (_url, options) => {
        requestBody = JSON.parse(options.body);
        return new Response(JSON.stringify({ id: "email-test-id" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      };

      try {
        await sendResendEmail({
          to: "customer@example.com",
          subject: "Prueba",
          html: "<p>Prueba</p>",
        });
        assert.equal(requestBody.from, "RouMenu <onboarding@resend.dev>");
        assert.equal(requestBody.to, "customer@example.com");
      } finally {
        globalThis.fetch = originalFetch;
      }
    },
  );
});

test("the shared sender stays active even if an old custom sender variable exists", async () => {
  await withEnvironment(
    {
      NODE_ENV: "production",
      RESEND_FROM_EMAIL: "RouMenu <notificaciones@roumenu.com>",
    },
    () => {
      assert.equal(isResendSandboxMode(), true);
      assert.equal(getResendFrom(), "RouMenu <onboarding@resend.dev>");
    },
  );
});
