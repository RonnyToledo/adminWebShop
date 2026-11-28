/**
 * Utilidades compartidas para mostrar categorías y monedas con nombre humano
 * mientras la base de datos sigue guardando el id/código.
 *
 * Regla: el VALOR de un <Select> es siempre el id/código estable; la ETIQUETA
 * es siempre el nombre legible. Nunca mostramos el código al usuario salvo que
 * no exista ningún nombre cargado (para no dejar un control vacío).
 */

const clean = (value) => {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  return text && text !== "[object Object]" ? text : "";
};

export function getCategoryValue(category) {
  return clean(category?.id ?? category?.categoryId ?? category?.codigo);
}

export function getCategoryLabel(category, fallback = "Sin categoría") {
  return (
    clean(category?.name) ||
    clean(category?.nombre) ||
    clean(category?.categoria) ||
    clean(category?.title) ||
    clean(category?.id) ||
    fallback
  );
}

export function getCurrencyValue(currency) {
  return clean(currency?.id ?? currency?.currencyId ?? currency?.codigo);
}

export function getCurrencyLabel(currency, fallback = "Sin moneda") {
  return (
    clean(currency?.nombre) ||
    clean(currency?.name) ||
    clean(currency?.label) ||
    fallback
  );
}

/**
 * El producto puede venir con el id, con el código o (datos viejos) con el
 * nombre. Resolvemos al valor real de la opción para que el Select no quede
 * en blanco y, a la vez, no cambiemos lo que se guarda en la base.
 */
export function resolveCatalogValue(storedValue, items, getValue, aliases = []) {
  const stored = clean(storedValue);
  if (!stored) return "";

  const exact = (items ?? []).find((item) => clean(getValue(item)) === stored);
  if (exact) return clean(getValue(exact));

  const aliased = (items ?? []).find((item) =>
    aliases.some((field) => clean(item?.[field]) === stored),
  );
  return aliased ? clean(getValue(aliased)) : stored;
}

export function resolveCategoryValue(storedValue, categories) {
  return resolveCatalogValue(storedValue, categories, getCategoryValue, [
    "id",
    "codigo",
    "name",
    "nombre",
  ]);
}

export function resolveCurrencyValue(storedValue, currencies) {
  return resolveCatalogValue(storedValue, currencies, getCurrencyValue, [
    "id",
    "codigo",
    "nombre",
    "name",
  ]);
}

/**
 * Conserva ids numéricos como número (lo espera el RPC create_product) y deja
 * ids UUID/código como texto. El label nunca interviene en el valor guardado.
 */
export function toStoredCurrencyValue(value, currencies) {
  const selected = (currencies ?? []).find(
    (currency) => clean(getCurrencyValue(currency)) === clean(value),
  );
  const raw = selected ? getCurrencyValue(selected) : clean(value);
  if (!raw) return null;

  const numeric = Number(raw);
  return Number.isFinite(numeric) ? numeric : raw;
}

/**
 * Base UI (componente usado por nuestro Select) solo muestra la etiqueta del
 * item seleccionado en el trigger cuando el Root recibe `items`. Sin esto,
 * pinta directamente el valor guardado (por ejemplo `26` en vez de `CUP`).
 * El valor sigue siendo el id/código estable; aquí solo declaramos su label.
 */
export function buildSelectItems(items, getValue, getLabel) {
  return (items ?? []).map((item) => ({
    value: getValue(item),
    label: getLabel(item),
  }));
}

export function buildCategorySelectItems(categories) {
  return buildSelectItems(categories, getCategoryValue, getCategoryLabel);
}

export function buildCurrencySelectItems(currencies) {
  return buildSelectItems(currencies, getCurrencyValue, getCurrencyLabel);
}
