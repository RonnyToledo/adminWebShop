"use client";
import { useEffect } from "react";

const MESSAGE = "Tenés cambios sin guardar. ¿Querés salir de todos modos?";

/**
 * Avisa antes de salir/recargar si hay cambios sin guardar.
 *
 * `beforeunload` cubre recargas y cierre de pestaña. En App Router las
 * navegaciones con <Link> son client-side y no disparan ese evento, así que
 * también interceptamos clics en anclas del mismo origen en fase de captura.
 * No parcheamos `router.push`: los flujos internos de guardado ya controlan
 * cuándo debe navegar la app.
 */
export default function ConfirmationOut({ action }) {
  useEffect(() => {
    if (!action) return undefined;

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      // Compatibilidad: algunos navegadores requieren `returnValue`.
      e.returnValue = "";
      return "";
    };

    const handleClickCapture = (e) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target =
        e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!target) return;
      if (target.hasAttribute("download")) return;

      const targetAttr = target.getAttribute("target");
      if (targetAttr && targetAttr !== "_self") return;

      const href = target.getAttribute("href");
      if (!href || href.startsWith("#")) return;

      let url;
      try {
        url = new URL(target.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }

      if (!window.confirm(MESSAGE)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleClickCapture, true);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleClickCapture, true);
    };
  }, [action]);

  return null;
}
