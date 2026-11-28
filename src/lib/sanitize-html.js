"use client";

import DOMPurify from "dompurify";

/**
 * Sanitiza HTML de contenido de blog antes de renderizarlo (preview o tienda).
 * Permite solo el subconjunto de etiquetas que el editor produce y neutraliza
 * scripts, handlers inline y URIs peligrosas.
 */
const ALLOWED_TAGS = [
  "h1", "h2", "h3", "h4", "h5", "h6",
  "p", "br", "hr", "pre", "code", "blockquote", "cite",
  "ul", "ol", "li",
  "strong", "em", "b", "i", "u", "s", "mark", "small", "sub", "sup", "span",
  "a", "img",
  "figure", "figcaption",
  "table", "thead", "tbody", "tr", "th", "td",
  "div", "section", "article", "aside",
];

const ALLOWED_ATTR = [
  "href", "title", "target", "rel",
  "src", "alt", "width", "height", "loading",
];

export function sanitizeBlogHtml(html) {
  if (typeof html !== "string" || !html.trim()) return "";

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i,
  });
}
