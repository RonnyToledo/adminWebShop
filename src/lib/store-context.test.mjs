import assert from "node:assert/strict";
import test from "node:test";
import {
  countEnabledContexts,
  normalizeStoreContexts,
  pickStoreContext,
} from "./store-context.js";

const contexts = [
  {
    store_id: "store-b",
    store_name: "Zulu",
    store_role: "owner",
    access_source: "owner",
    access_enabled: true,
    store_active: true,
  },
  {
    store_id: "store-a",
    store_name: "Alfa",
    store_role: "editor",
    access_source: "membership",
    access_enabled: true,
    store_active: true,
  },
  {
    store_id: "store-c",
    store_name: "Historial",
    store_role: "admin",
    access_source: "membership",
    access_enabled: false,
    store_active: true,
  },
];

test("normalizeStoreContexts keeps one row per store and owns the role", () => {
  const normalized = normalizeStoreContexts([
    ...contexts,
    {
      store_id: "store-a",
      store_name: "Alfa",
      store_role: "owner",
      access_source: "owner",
      access_enabled: true,
    },
  ]);

  assert.equal(normalized.length, 3);
  const repeated = normalized.find((item) => item.store_id === "store-a");
  assert.equal(repeated.access_source, "owner");
  assert.equal(repeated.store_role, "owner");
});

test("normalizeStoreContexts orders owned stores before memberships", () => {
  const normalized = normalizeStoreContexts(contexts);
  assert.deepEqual(
    normalized.map((item) => item.store_id),
    ["store-b", "store-a", "store-c"],
  );
});

test("normalizeStoreContexts drops malformed and duplicate store ids", () => {
  const normalized = normalizeStoreContexts([
    null,
    {},
    { store_id: "store-a", access_source: "membership" },
    { store_id: "store-a", access_source: "owner" },
    { store_id: "   ", access_source: "owner" },
  ]);

  assert.deepEqual(
    normalized.map((item) => item.store_id),
    ["store-a"],
  );
  assert.equal(normalized[0].access_source, "owner");
});

test("a single enabled context auto-selects without asking", () => {
  const single = normalizeStoreContexts([contexts[1], contexts[2]]);
  const picked = pickStoreContext(single, null);

  assert.equal(picked.context.store_id, "store-a");
  assert.equal(picked.needsSelection, false);
  assert.equal(countEnabledContexts(single), 1);
});

test("multiple enabled contexts require explicit selection", () => {
  const normalized = normalizeStoreContexts(contexts);
  const picked = pickStoreContext(normalized, null);

  assert.equal(picked.needsSelection, true);
  assert.equal(countEnabledContexts(normalized), 2);
});

test("a valid preferred store wins over the default order", () => {
  const normalized = normalizeStoreContexts(contexts);
  const picked = pickStoreContext(normalized, "store-a");

  assert.equal(picked.context.store_id, "store-a");
  assert.equal(picked.needsSelection, false);
});

test("a preferred store without access is ignored", () => {
  const normalized = normalizeStoreContexts(contexts);

  const disabled = pickStoreContext(normalized, "store-c");
  assert.equal(disabled.context.store_id, "store-b");
  assert.equal(disabled.needsSelection, true);

  const unknown = pickStoreContext(normalized, "store-zzz");
  assert.equal(unknown.context.store_id, "store-b");
  assert.equal(unknown.needsSelection, true);
});

test("no enabled contexts means no access and no selection gate", () => {
  const onlyHistory = normalizeStoreContexts([contexts[2]]);
  const picked = pickStoreContext(onlyHistory, null);

  assert.equal(picked.context, null);
  assert.equal(picked.needsSelection, false);
  assert.equal(countEnabledContexts(onlyHistory), 0);
});
