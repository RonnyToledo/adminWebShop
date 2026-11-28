"use client";

import { Children, isValidElement } from "react";

/**
 * Adapta el prop histórico `asChild` a la API de composición de Base UI
 * (`render={<Element />}` + `nativeButton` acorde al hijo).
 *
 * Base UI no soporta `asChild`: sin esta traducción, termina como atributo
 * inválido en el DOM ("React does not recognize the `asChild` prop").
 *
 * `nativeButton` paridad:
 *  - hijos que renderizan un `<button>` (intrinsic o componente cuyo nombre
 *    contenga "button", como `Button`/`ButtonPrimitive`) → `nativeButton: true`.
 *  - cualquier otro elemento (`<a>`/`Link`/`div`/...) → `nativeButton: false`.
 *
 * Uso:
 *   const rest = asChildProps({ asChild, children, ...props });
 *   return <PrimitiveTrigger {...rest} />;
 */
export function asChildProps({ asChild, children, ...props }) {
  if (asChild && Children.count(children) === 1 && isValidElement(Children.only(children))) {
    const child = Children.only(children);
    const type = child.type;
    const typeName = typeof type === "string" ? type : (type?.displayName ?? type?.name ?? "");
    const looksLikeButton =
      type === "button" || /button/i.test(typeName);
    return {
      render: child,
      nativeButton: looksLikeButton,
      ...props,
    };
  }
  return { children, ...props };
}
