import assert from "node:assert/strict";
import test from "node:test";
import { mapProduct, mapStore, parseJsonValue } from "./schema-compat.js";

test("mapStore exposes the normalized cart flag to RouAdmin settings", () => {
  assert.equal(mapStore({ cart_enabled: true }).carrito, true);
  assert.equal(mapStore({ cart_enabled: false, carrito: true }).carrito, false);
  assert.equal(mapStore({ carrito: true }).carrito, true);
});

test("mapProduct exposes normalized product settings and parses characteristics", () => {
  const product = mapProduct({
    product_id: "product-1",
    category_id: "category-1",
    default_currency_id: 3,
    description: "Descripción",
    for_sale: true,
    favorite: true,
    characteristics: '["vegano","sin azúcar"]',
    product_variants: [{ id: "variant-1" }],
  });

  assert.equal(product.productId, "product-1");
  assert.equal(product.caja, "category-1");
  assert.equal(product.default_moneda, 3);
  assert.equal(product.descripcion, "Descripción");
  assert.equal(product.venta, true);
  assert.equal(product.favorito, true);
  assert.deepEqual(product.caracteristicas, ["vegano", "sin azúcar"]);
  assert.deepEqual(product.product_variants, [{ id: "variant-1" }]);
});

test("already-parsed JSONB characteristics are preserved", () => {
  const tags = ["nuevo", "oferta"];

  assert.equal(parseJsonValue(tags, []), tags);
  assert.deepEqual(mapProduct({ characteristics: tags }).caracteristicas, tags);
});
