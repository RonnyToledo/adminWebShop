/**
 * Contrato común de edición de tiendas.
 * Cada pantalla solo puede comparar y solicitar persistencia de estos campos.
 * La API aplica la misma lista como lista blanca del lado servidor.
 */
export const STORE_SECTION_FIELDS = Object.freeze({
  configuration: Object.freeze([
    "name",
    "parrrafo",
    "local",
    "cell",
    "email",
    "direccion",
    "municipality",
    "history",
    "region",
    "country_code",
    "ubicacion",
    "carrito",
    "stocks",
    "domicilio",
    "accept_orders_when_closed",
    "horarios",
    "monedas",
    "urlPosterNew",
    "bannerNew",
  ]),
  delivery: Object.freeze(["envios"]),
  social: Object.freeze(["redes", "contacto"]),
  theme: Object.freeze([
    "color",
    "color_automatic",
    "order_config",
    "catalog_layout",
    "minimalista",
    "view_news",
    "category_hidden",
  ]),
});
