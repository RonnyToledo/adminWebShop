"use client";

import { Children, isValidElement } from "react";

/**
 * Adapta el prop histórico `asChild` a la API de composición de Base UI.
 *
 * Base UI no soporta `asChild`: sin esta traducción, termina como atributo
 * inválido en el DOM ("React does not recognize the `asChild` prop").
 *
 * Uso:
 *   const rest = asChildProps({ asChild, children, ...props });
 *   return <PrimitiveTrigger {...rest} />;
 */
export function asChildProps({ asChild, children, ...props }) {
  if (asChild && Children.count(children) === 1 && isValidElement(Children.only(children))) {
    const child = Children.only(children);
    return { render: child, ...props };
  }
  return { children, ...props };
}
