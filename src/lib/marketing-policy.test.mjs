import assert from "node:assert/strict";
import test from "node:test";
import {
  filterConfirmedBuyerEmails,
  filterConfirmedMarketingEmails,
} from "./marketing-policy.js";

test("marketing recipients are normalized, deduplicated and globally suppressed", () => {
  assert.deepEqual(
    filterConfirmedMarketingEmails([
      " customer@example.com ",
      "CUSTOMER@example.com",
      "RONNYTOLEDO33@GMAIL.COM",
      "not-an-email",
    ]),
    ["customer@example.com"],
  );
});

test("buyer campaigns only include confirmed subscribers who have an order", () => {
  assert.deepEqual(
    filterConfirmedBuyerEmails(
      ["buyer@example.com", "subscriber@example.com", "ronnytoledo33@gmail.com"],
      ["BUYER@example.com", "ronnytoledo33@gmail.com"],
    ),
    ["buyer@example.com"],
  );
});
