"use client";

import { useEffect } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { reportError } from "@/lib/monitoring/report-error";

export function ErrorMonitoring() {
  useEffect(() => {
    let active = true;

    const send = async (error, context) => {
      let accessToken = null;
      try {
        const client = getSupabaseClient();
        const { data } = await client?.auth.getSession();
        accessToken = data?.session?.access_token ?? null;
      } catch {
        // Anonymous reporting remains available if session lookup fails.
      }
      if (active) reportError(error, context, accessToken);
    };

    const handleError = (event) => {
      void send(event.error ?? event.message, {
        error_type: "UNCAUGHT_CLIENT_ERROR",
        metadata: {
          filename: event.filename,
          line: event.lineno,
          column: event.colno,
        },
      });
    };

    const handleRejection = (event) => {
      void send(event.reason, { error_type: "UNHANDLED_REJECTION" });
    };

    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleRejection);

    return () => {
      active = false;
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleRejection);
    };
  }, []);

  return null;
}
