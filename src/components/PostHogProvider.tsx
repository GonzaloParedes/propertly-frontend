"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { initAnalytics, trackPageview, urlSinDatosSensibles } from "@/lib/analytics";

/**
 * Un `$pageview` por cambio de ruta (carga inicial y navegación SPA). `capture_pageview` está apagado en
 * PostHog: si no, App Router no contaría las navegaciones del lado del cliente. La URL viaja sin query
 * salvo `utm_*`, así que un `?token=` jamás sale; y como la clave es esa URL ya limpia, cambiar sólo
 * parámetros ajenos (`?plan=PRO`) tampoco dispara otro pageview.
 */
function PageviewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const ultima = useRef<string | null>(null);

  useEffect(() => {
    const url = urlSinDatosSensibles(`${pathname}?${searchParams.toString()}`, window.location.origin);
    // El ref sobrevive al doble efecto de Strict Mode: evita el pageview duplicado.
    if (!url || ultima.current === url) return;
    ultima.current = url;
    trackPageview(url);
  }, [pathname, searchParams]);

  return null;
}

/** Inicia PostHog (si hay key) y registra los pageviews. No renderiza nada. */
export function PostHogProvider() {
  useEffect(() => {
    initAnalytics();
  }, []);

  // `useSearchParams` fuera de un Suspense rompería el prerender estático del build.
  return (
    <Suspense fallback={null}>
      <PageviewTracker />
    </Suspense>
  );
}
