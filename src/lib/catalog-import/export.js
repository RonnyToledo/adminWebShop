import {
  getCategoryLabel,
  getCategoryValue,
  getCurrencyLabel,
  getCurrencyValue,
} from "../catalog-options.js";

export const CATALOG_EXPORT_COLUMNS = [
  "Producto",
  "Precio",
  "Stock",
  "Descripción",
  "Imagen",
  "Categoría",
  "Moneda",
  "Variantes",
];

const clean = (value) => String(value ?? "").trim();

function findCatalogItem(items, value, getValue, getLabel) {
  const stored = clean(value);
  return (
    (items ?? []).find(
      (item) =>
        clean(getValue(item)) === stored ||
        clean(getLabel(item)).toLowerCase() === stored.toLowerCase(),
    ) ?? null
  );
}

function getVariants(product) {
  const variants =
    product?.product_variants?.length > 0
      ? product.product_variants
      : (product?.variants ?? []);
  const defaultIndex = variants.findIndex(
    (variant) =>
      variant?.default_variant || variant?.attributes?.es_default === true,
  );
  return variants.map((variant, index) => ({
    label: variant?.label ?? "",
    attributes: variant?.attributes ?? {},
    price: variant?.price ?? 0,
    old_price: variant?.old_price ?? 0,
    stock: variant?.stock ?? 0,
    image: variant?.image ?? "",
    default_variant: index === (defaultIndex === -1 ? 0 : defaultIndex),
  }));
}

export function buildCatalogExportRows(
  products,
  categories = [],
  currencies = [],
) {
  return (products ?? []).map((product) => {
    const variants = getVariants(product);
    const defaultVariant =
      variants.find((variant) => variant.default_variant) ?? variants[0] ?? {};
    const categoryValue =
      clean(product?.caja) ||
      clean(product?.category_id) ||
      clean(product?.categoryId);
    const currencyValue =
      clean(product?.default_moneda) ||
      clean(product?.default_currency_id) ||
      clean(product?.currency_id);
    const category = findCatalogItem(
      categories,
      categoryValue,
      getCategoryValue,
      getCategoryLabel,
    );
    const currency = findCatalogItem(
      currencies,
      currencyValue,
      getCurrencyValue,
      getCurrencyLabel,
    );
    const descriptionSection = (product?.info_sections ?? []).find(
      (section) => section?.id === "description",
    );

    return {
      Producto: product?.title ?? "",
      Precio:
        defaultVariant.price !== undefined &&
        defaultVariant.price !== null &&
        defaultVariant.price !== ""
          ? defaultVariant.price
          : (product?.price ?? ""),
      Stock:
        defaultVariant.stock !== undefined &&
        defaultVariant.stock !== null &&
        defaultVariant.stock !== ""
          ? defaultVariant.stock
          : (product?.stock ?? 0),
      Descripción:
        clean(product?.descripcion) ||
        clean(product?.description) ||
        clean(descriptionSection?.content),
      Imagen: clean(defaultVariant.image) || clean(product?.image),
      Categoría:
        (category && getCategoryLabel(category)) ||
        product?.category_name ||
        clean(categoryValue),
      Moneda:
        (currency && getCurrencyLabel(currency)) ||
        product?.currency_name ||
        clean(currencyValue),
      Variantes: JSON.stringify(variants),
    };
  });
}

function quoteCsvCell(value) {
  const text =
    value === null || value === undefined
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function serializeCatalogExportCsv(rows) {
  const lines = [
    CATALOG_EXPORT_COLUMNS.map(quoteCsvCell).join(","),
    ...(rows ?? []).map((row) =>
      CATALOG_EXPORT_COLUMNS.map((column) => quoteCsvCell(row?.[column])).join(
        ",",
      ),
    ),
  ];

  return `\uFEFF${lines.join("\r\n")}`;
}
