import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import {
  buildImportRow,
  detectColumnMapping,
  resolveImportedVariantImage,
} from "./normalize.js";
import {
  buildCatalogExportRows,
  serializeCatalogExportCsv,
} from "./export.js";
import { matchesProductDescription } from "../product-description.js";

test("catalog CSV export can be parsed back with products and variants intact", () => {
  const products = [
    {
      productId: "product-1",
      title: 'Té "especial", grande',
      descripcion: "Hecho en casa, sin azúcar.",
      caja: "category-1",
      default_moneda: "currency-1",
      product_variants: [
        {
          label: "Pequeño",
          attributes: { size: "S" },
          price: 2.5,
          old_price: 3,
          stock: 8,
          image: "https://cdn.example.test/small.png",
          default_variant: false,
        },
        {
          label: "Grande",
          attributes: { size: "L" },
          price: 4.75,
          old_price: 5,
          stock: 3,
          image: "https://cdn.example.test/large.png",
          default_variant: true,
        },
      ],
    },
  ];
  const rows = buildCatalogExportRows(
    products,
    [{ id: "category-1", name: "Bebidas" }],
    [{ id: "currency-1", nombre: "USD" }],
  );
  const csv = serializeCatalogExportCsv(rows);
  const workbook = XLSX.read(new TextEncoder().encode(csv).buffer, {
    type: "array",
    raw: true,
  });
  const parsedRows = XLSX.utils.sheet_to_json(
    workbook.Sheets[workbook.SheetNames[0]],
    { defval: "" },
  );
  const mapping = detectColumnMapping(Object.keys(parsedRows[0]));
  const imported = buildImportRow(parsedRows[0], mapping, 0);

  assert.equal(imported.title, products[0].title);
  assert.equal(imported.description, products[0].descripcion);
  assert.equal(imported.price, 4.75);
  assert.equal(imported.categoryHint, "Bebidas");
  assert.equal(imported.currencyHint, "USD");
  assert.equal(imported.variantsError, "");
  assert.deepEqual(imported.variants, [
    {
      label: "Pequeño",
      attributes: { size: "S" },
      price: 2.5,
      old_price: 3,
      stock: 8,
      image: "https://cdn.example.test/small.png",
      default_variant: false,
    },
    {
      label: "Grande",
      attributes: { size: "L" },
      price: 4.75,
      old_price: 5,
      stock: 3,
      image: "https://cdn.example.test/large.png",
      default_variant: true,
    },
  ]);
});

test("invalid variants JSON is surfaced as a row validation error", () => {
  const raw = {
    Producto: "Té",
    Precio: "3,50",
    Variantes: '{"label":"sin cerrar"',
  };
  const mapping = detectColumnMapping(Object.keys(raw));
  const imported = buildImportRow(raw, mapping, 0);

  assert.equal(imported.price, 3.5);
  assert.match(imported.variantsError, /JSON válido/);
  assert.ok(imported.errors.includes(imported.variantsError));
});

test("fractional stock and previous prices are rejected for bigint columns", () => {
  const raw = {
    Producto: "Té",
    Precio: "3,50",
    Stock: "2,5",
    Variantes: JSON.stringify([
      { price: 3.5, old_price: 12.5, stock: 2.5 },
    ]),
  };
  const mapping = detectColumnMapping(Object.keys(raw));
  const imported = buildImportRow(raw, mapping, 0);

  assert.ok(imported.errors.includes("El stock debe ser un número entero."));
  assert.ok(
    imported.errors.includes(
      "El stock de las variantes debe ser un número entero.",
    ),
  );
  assert.ok(
    imported.errors.includes(
      "El precio anterior de las variantes debe ser un número entero.",
    ),
  );
});

test("catalog import uses the uploaded image for the default variant", () => {
  const sourceImage = "https://images.example.test/product.png";
  const uploadedImage = "https://res.cloudinary.example/product.png";

  assert.equal(
    resolveImportedVariantImage(
      sourceImage,
      sourceImage,
      uploadedImage,
      true,
    ),
    uploadedImage,
  );
  assert.equal(
    resolveImportedVariantImage(
      "https://images.example.test/variant.png",
      sourceImage,
      uploadedImage,
      false,
    ),
    "https://images.example.test/variant.png",
  );
  assert.equal(resolveImportedVariantImage(sourceImage, sourceImage, null, true), null);
});

test("semicolon-delimited CSV handles BOM, accents and regional decimals", () => {
  const csv =
    '\uFEFF"Producto";"Precio";"Descripción"\r\n"Café";"1,50";"Grano tostado"';
  const workbook = XLSX.read(new TextEncoder().encode(csv).buffer, {
    type: "array",
    raw: true,
  });
  const rows = XLSX.utils.sheet_to_json(
    workbook.Sheets[workbook.SheetNames[0]],
    { defval: "" },
  );
  const mapping = detectColumnMapping(Object.keys(rows[0]));
  const imported = buildImportRow(rows[0], mapping, 0);

  assert.equal(imported.title, "Café");
  assert.equal(imported.price, 1.5);
  assert.equal(imported.description, "Grano tostado");
});

test("a RouAI-approved description is not regenerated during product save", () => {
  const sections = [
    { id: "description", content: "Descripción revisada por RouAI." },
  ];

  assert.equal(
    matchesProductDescription("Descripción revisada por RouAI.", sections),
    true,
  );
  assert.equal(
    matchesProductDescription("Descripción anterior.", sections),
    false,
  );
});
