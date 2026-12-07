import { timingSafeEqual } from "node:crypto";

export function hasValidBearerSecret(request, secret) {
  if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 32) {
    return false;
  }

  const match = /^Bearer ([^\s]+)$/i.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!match) return false;

  const expected = Buffer.from(secret, "utf8");
  const received = Buffer.from(match[1], "utf8");
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}
