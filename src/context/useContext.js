"use client";

import React, {
  createContext,
  useEffect,
  useState,
  useContext,
  useCallback,
  useRef,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import HeaderAdmin from "@/components/Chadcn-components/General/HeaderAdmin";
import AppSidebar from "@/components/Chadcn-components/General/AppSidebar";
import MobileNav from "@/components/Chadcn-components/General/MobileNav";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "sonner";
import { MessageCircle, X } from "lucide-react";
import { authService } from "@/lib/supabase";
import { supabase } from "@/lib/supa";
import { setSelectedStoreContext } from "@/lib/supabaseApi";
import StoreSelectionGate from "@/components/Chadcn-components/General/StoreSelectionGate";
import { useSessionSyncOnVisibility } from "@/hooks/useSessionSync";

export const ThemeContext = createContext();
export const HeaderActionsContext = createContext({
  actions: [],
  setActions: () => {},
});

export function useHeaderActions(actions) {
  const { setActions } = useContext(HeaderActionsContext);

  useEffect(() => {
    setActions(actions);
    return () =>
      setActions((current) => (current === actions ? [] : current));
  }, [actions, setActions]);
}

const initialState = {
  store: {
    moneda: [],
    moneda_default: [],
    horarios: [],
    comentario: [],
    categorias: [],
    envios: [],
  },
  products: [],
  code: [],
  orders: [],
  events: [],
  ga: {
    filterDatesInLast30Days: [],
    filterDatesInLast7Days: [],
    contarVisitasPorHora: [],
  },
  store_role: null,
};

const PROTECTED_ROUTES = [
  "/conditions-of-service",
  "/team-of-service",
  "/welcome",
  "/mi-opinion",
  "/settings/feedback",
  "/account/feedback",
];

const SESSION_INVALID_TYPES = new Set([
  "NO_USER",
  "INVALID_JWT",
  "JWT_ERROR",
  "PARSE_ERROR",
]);

const SIDEBAR_STORAGE_KEY = "roumenu:sidebar-open";

// --header-height debe coincidir con la altura del header (h-14 = 3.5rem)
const SIDEBAR_STYLE = {
  "--header-height": "3.5rem",
  "--sidebar-width": "16rem",
  "--sidebar-width-icon": "4rem",
};

const PUBLIC_ROUTES = [
  "/configPage",
  "/login",
  "/forgotPassword",
  "/resetPassword",
  "/auth/callback",
  "/auth/verification",
  "/createAccount",
  "/updatePassword",
  "/updatePassword/updatePassword",
];

function buildWebshopState(previous, data) {
  if (!data || Object.keys(data).length === 0) return previous ?? initialState;
  return {
    ...previous, // ← parte de lo que ya había, no de initialState
    ...data,
    store: { ...previous?.store, ...(data.store || {}) },
    ga: data.ga ? { ...previous?.ga, ...data.ga } : previous?.ga,
    store_role: data.store_role ?? previous?.store_role ?? null,
  };
}
// ─────────────────────────────────────────────────────────────────────────────
// isAddMode: viene del layout y señala que el usuario quiere añadir una segunda
// cuenta mientras ya tiene sesión activa. En ese caso NO redirigimos a "/" aunque
// haya user, y dejamos que /login muestre el formulario normalmente.
// ─────────────────────────────────────────────────────────────────────────────
export default function MyProvider({
  children,
  user,
  data,
  sessionError,
  isAddMode = false,
}) {
  const [webshop, setWebshop] = useState(() => buildWebshopState(data));
  const [headerActions, setHeaderActions] = useState([]);
  // Dock lateral expandido/contraído (persistido)
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") setSidebarOpen(true);
    } catch {}
  }, []);

  const handleSidebarOpenChange = useCallback((open) => {
    setSidebarOpen(open);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(open));
    } catch {}
  }, []);

  const router = useRouter();
  const pathname = usePathname();
  const [switchingStore, setSwitchingStore] = useState(false);

  const switchStore = useCallback(
    async (storeId) => {
      if (!storeId) return { ok: false, error: "Tienda no indicada." };
      // Con la puerta de selección abierta hay que persistir la preferencia
      // aunque sea la tienda preseleccionada por defecto; si no, la puerta
      // nunca se cerraría.
      if (
        storeId === webshop?.selected_store_context?.store_id &&
        webshop?.needs_store_selection !== true
      ) {
        return { ok: true };
      }

      setSwitchingStore(true);
      try {
        const result = await setSelectedStoreContext(storeId);
        if (!result?.ok) {
          return result ?? { ok: false, error: "No se pudo cambiar de tienda." };
        }

        // Evita mostrar datos de la tienda anterior mientras el servidor
        // vuelve a renderizar el contexto nuevo.
        setWebshop((previous) => ({
          ...(previous ?? initialState),
          // No se conserva ningún dato de la tienda anterior: el servidor
          // vuelve a cargar el contexto nuevo en el siguiente render.
          store: { ...initialState.store, UUID: storeId },
          products: [],
          code: [],
          orders: [],
          events: [],
          ga: initialState.ga,
          is_store_owner:
            result.context.access_source === "owner" &&
            result.context.store_role === "owner",
          selected_store_context: result.context,
          store_role: result.context.store_role,
          access_source: result.context.access_source,
          store_active: result.context.store_active,
          needs_store_selection: false,
        }));

        router.refresh();
        return { ok: true, context: result.context };
      } catch (error) {
        return {
          ok: false,
          error: error?.message ?? "No se pudo cambiar de tienda.",
        };
      } finally {
        setSwitchingStore(false);
      }
    },
    [
      router,
      webshop?.selected_store_context?.store_id,
      webshop?.needs_store_selection,
    ],
  );

  const isInitialized = useRef(false);
  const isLogin = useRef(false);
  const previousPathname = useRef(pathname);

  const isPublicRoute = PUBLIC_ROUTES.includes(pathname);
  const isProtectedRoute = PROTECTED_ROUTES.includes(pathname);
  const isRouAIGuideRoute = pathname === "/rouai-guide" || pathname === "/help/rouai";
  const accessResolved =
    data != null &&
    data.store_access_resolved !== false &&
    Object.prototype.hasOwnProperty.call(data, "store_role");
  const hasStoreAccess =
    data?.has_store_access ?? Boolean(data?.store_role);
  const needsOnboarding = accessResolved && !hasStoreAccess;
  const isWelcomeRoute = pathname === "/welcome";

  const handleSessionInvalid = useCallback(() => {
    if (isPublicRoute) return;

    sessionStorage.setItem("pathRedirect", pathname);
    window.location.replace("/login");
  }, [isPublicRoute, pathname]);

  useSessionSyncOnVisibility({
    onSessionInvalid: handleSessionInvalid,
    enabled: !isPublicRoute && Boolean(user),
  });

  // ── Manejo de errores de sesión server-side ───────────────────────────────
  useEffect(() => {
    if (sessionError) {
      const isCriticalError = SESSION_INVALID_TYPES.has(sessionError);

      if (isCriticalError) {
        if (!isPublicRoute) {
          sessionStorage.setItem("pathRedirect", pathname);
          router.replace("/login");
        }
      } else {
        console.warn(
          `[MyProvider] ⚠️ Error de sesión no crítico (${sessionError}) - continuando`,
        );
      }
    }
  }, [sessionError, isPublicRoute, pathname, router]);

  // Si el layout recibió un error transitorio y no pudo resolver al usuario,
  // revalidar contra el servidor y refrescar el render cuando la sesión siga
  // activa, en lugar de dejar la vista bloqueada o expulsar al usuario.
  useEffect(() => {
    if (user || !sessionError || SESSION_INVALID_TYPES.has(sessionError)) {
      return undefined;
    }

    let cancelled = false;
    let retryTimer = null;

    const recoverSession = async () => {
      const session = await authService.checkSession();
      if (cancelled) return;

      if (session.status === "authenticated") {
        router.refresh();
        return;
      }

      if (session.status === "unauthenticated") {
        if (!isPublicRoute) {
          sessionStorage.setItem("pathRedirect", pathname);
          router.replace("/login");
        }
        return;
      }

      if (!isPublicRoute) {
        retryTimer = window.setTimeout(recoverSession, 5000);
      }
    };

    retryTimer = window.setTimeout(recoverSession, 1500);

    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [user, sessionError, isPublicRoute, pathname, router]);

  // ── Guard principal de rutas ──────────────────────────────────────────────
  const handleUserValidation = useCallback(async () => {
    // ── NUEVO: si estamos en modo "añadir cuenta", dejar pasar siempre,
    // incluso si hay un user activo. El formulario de login mostrará
    // el flujo para registrar la segunda cuenta.
    if (isAddMode && isPublicRoute) return;

    // Rutas públicas sin sesión: dejar pasar
    if (isPublicRoute && !isLogin.current) return;

    // Sin usuario autenticado
    if (!user) {
      // Solo los errores que confirman sesión inválida pueden expulsar.
      // Timeouts, fallos de red o excepciones del servidor son transitorios
      // y se reintentan sin cerrar la sesión del usuario.
      if (sessionError && !SESSION_INVALID_TYPES.has(sessionError)) return;

      if (isPublicRoute) return;

      sessionStorage.setItem("pathRedirect", pathname);

      router.replace("/login");
      return;
    }

    // Estas rutas solo requieren sesión; no requieren pertenecer a una tienda.
    if (isProtectedRoute && !isWelcomeRoute) return;

    // Una consulta de tienda fallida no significa que el usuario no tenga tienda.
    // Esperar evita enviarlo erróneamente al onboarding.
    if (!isWelcomeRoute && !accessResolved) return;

    if (needsOnboarding) {
      if (!isWelcomeRoute) {
        router.replace("/welcome");
      }

      if (user && data && !isInitialized.current) {
        setWebshop(buildWebshopState(data));
        isInitialized.current = true;
      }
      return;
    }

    if (isWelcomeRoute) {
      router.replace("/");
      return;
    }

    if (user && data && !isInitialized.current) {
      setWebshop(buildWebshopState(data));
      isInitialized.current = true;
      const redirectTo = sessionStorage.getItem("pathRedirect");
      if (redirectTo) {
        sessionStorage.removeItem("pathRedirect");
        router.replace(redirectTo);
      }
    }
  }, [
    user,
    data,
    pathname,
    isPublicRoute,
    isProtectedRoute,
    accessResolved,
    isWelcomeRoute,
    needsOnboarding,
    sessionError,
    isAddMode,
    router,
  ]);

  useEffect(() => {
    if (user) isLogin.current = true;
    handleUserValidation();
  }, [handleUserValidation, user]);

  useEffect(() => {
    if (!user) {
      isInitialized.current = false;
      isLogin.current = false;
      setWebshop(initialState);
      return;
    }
    setWebshop((prev) => buildWebshopState(prev, data));
    isInitialized.current = true;
  }, [user, data]);

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      previousPathname.current = pathname;
    }
  }, [pathname]);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChange((authUser, event) => {
      // INITIAL_SESSION puede llegar como null antes de que el cliente
      // termine de leer las cookies que el servidor acaba de establecer.
      if (event === "INITIAL_SESSION") return;

      if (!authUser && user && event === "SIGNED_OUT") {
        // SIGNED_OUT local puede deberse a una lectura obsoleta de cookies;
        // confirmar contra el servidor antes de expulsar al usuario.
        void (async () => {
          const session = await authService.checkSession();
          if (session.status !== "unauthenticated") return;

          isInitialized.current = false;
          isLogin.current = false;
          setWebshop(initialState);

          if (!PUBLIC_ROUTES.includes(pathname)) {
            sessionStorage.setItem("pathRedirect", pathname);
            router.replace("/login");
          }
        })();
      }
    });
    return unsubscribe;
  }, [user, pathname, router]);

  useEffect(() => {
    if (!user) return;

    const channel = supabase.channel(`realtime-user-${user}`);

    channel
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "store_members",
          filter: `user_id=eq.${user}`,
        },
        (payload) => {
          router.refresh();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user",
          filter: `id=eq.${user}`,
        },
        (payload) => {
          router.refresh();
        },
      )
      .subscribe((status, err) => {
        console.info("Realtime status:", status, err);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, router]);
  const showChrome = !isPublicRoute && !isProtectedRoute;
  const showNav = showChrome && !isRouAIGuideRoute;

  return (
    <HeaderActionsContext.Provider
      value={{ actions: headerActions, setActions: setHeaderActions }}
    >
      <ThemeContext.Provider
        value={{ webshop, setWebshop, switchStore, switchingStore }}
      >
        <Toaster position="top-center" />
        <StoreSelectionGate ThemeContext={ThemeContext} />
        {/* Único provider. En columna: header arriba y, debajo, dock + contenido */}
        <SidebarProvider
          open={sidebarOpen}
          onOpenChange={handleSidebarOpenChange}
          className="min-h-dvh flex-col"
          style={SIDEBAR_STYLE}
        >
          {showChrome && (
            <HeaderAdmin
              ThemeContext={ThemeContext}
              showSidebarToggle={showNav}
            />
          )}
          <div className="flex w-full flex-1">
            {showNav && <AppSidebar ThemeContext={ThemeContext} />}
            <div className="w-full min-w-0 flex-1 lg:pb-0">{children}</div>
          </div>
          {showNav && <MobileNav ThemeContext={ThemeContext} />}
        </SidebarProvider>
      </ThemeContext.Provider>
    </HeaderActionsContext.Provider>
  );
}
