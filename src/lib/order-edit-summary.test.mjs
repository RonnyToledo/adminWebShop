import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateOrderEditSummary } from "./order-edit-summary.js";

test("recalculates the total and removes zero-quantity lines from the count", () => {
  const summary = calculateOrderEditSummary(
    { pedido: [{ Cant: 0, price: 100 }], code: { discount: 0 } },
    100,
  );

  assert.deepEqual(summary, { subtotal: 0, total: 100, itemCount: 0 });
});

test("includes packaging, add-ons, discount, and shipping in the edited total", () => {
  const summary = calculateOrderEditSummary(
    {
      pedido: [
        {
          Cant: 2,
          price: 50,
          embalaje: 5,
          agregados: [{ cant: 1, price: 20 }],
        },
      ],
      code: { discount: 10 },
    },
    100,
  );

  assert.deepEqual(summary, { subtotal: 121.5, total: 221.5, itemCount: 1 });
});
