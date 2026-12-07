import assert from "node:assert/strict";
import test from "node:test";
import { hasValidBearerSecret } from "./cron-auth.mjs";

const secret = "a".repeat(64);

function request(authorization) {
  return new Request("https://rouadmin.example/api/tienda/tienda/GA", {
    headers: authorization ? { authorization } : {},
  });
}

test("accepts a matching high-entropy Bearer secret", () => {
  assert.equal(hasValidBearerSecret(request(`Bearer ${secret}`), secret), true);
});

test("rejects absent, malformed, short, or incorrect secrets", () => {
  assert.equal(hasValidBearerSecret(request(), secret), false);
  assert.equal(hasValidBearerSecret(request(secret), secret), false);
  assert.equal(
    hasValidBearerSecret(request("Bearer wrong"), secret),
    false,
  );
  assert.equal(hasValidBearerSecret(request("Bearer short"), "short"), false);
});
