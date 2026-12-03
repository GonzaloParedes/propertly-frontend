/**
 * Analítica de producto con PostHog (ALQ-249). Sólo eventos de funnel y pageviews, sin datos personales.
 *
 * PostHog existe únicamente si hay `NEXT_PUBLIC_POSTHOG_KEY` (que Next inlinea en build) y estamos en el
 * browser. Sin key —local, CI, tests, SSR— todos los helpers son no-ops silenciosos. Y ninguno tira jamás:
 * si PostHog falla, la UI sigue igual.
 *
 * Decisiones de privacidad (ver también `iniciar`):
 * - `autocapture: false`: no se captura ningún click ni valor de campo; sólo viaja lo que se envía acá.
 * - Sin session recording, heatmaps, dead clicks, surveys ni captura de excepciones (de eso se ocupa Sentry).
 * - `person_profiles: "identified_only"`: nadie tiene perfil hasta que `identifyUser` lo crea, y sólo con el id.
 * - `$current_url`/`$referrer` salen sin query, salvo `utm_*`: los enlaces de correo y recupero de
 *   contraseña llevan `?token=…` y ese token nunca debe llegar a PostHog (ver `urlSinDatosSensibles`).
 * - `advanced_disable_flags: true`: no usamos feature flags, y el `POST /flags/` de posthog-js manda
 *   `person_properties.$initial_current_url`/`$initial_referrer` con la URL completa (token y hash incluidos)
 *   sin pasar por `before_send`, que sólo corre para eventos de captura. Se corta el request de raíz.
 *   (`advanced_disable_feature_flags` NO sirve: deja correr `/flags/` sin evaluar flags.)
 * - `capture_performance: false`: sin métricas de rendimiento web (traen URLs de recursos y navegación).
 */
import posthog, { type CaptureResult } from "posthog-js";

export const POSTHOG_HOST_POR_DEFECTO = "https://us.i.posthog.com";

/** Herramientas de la sección Herramientas del panel (`/dashboard/herramientas/[tool]`). */
export type NombreDeHerramienta = "calculadora" | "bcra" | "predictor";

/**
 * Los eventos y sus propiedades. Sólo metadata no sensible: nada de DNI/CUIT, correos, contraseñas,
 * montos de contratos ni nombres. Agregar una propiedad acá es una decisión de privacidad.
 */
export interface EventosDeAnalitica {
  user_registered: undefined;
  email_verified: undefined;
  property_created: undefined;
  contract_created: undefined;
  subscription_started: { plan: "PRO" | "ULTRA"; billing_period?: "MONTHLY" | "YEARLY"; trial?: boolean };
  subscription_activated: { plan: "BASIC" | "PRO" | "ULTRA"; billing_period?: "MONTHLY" | "YEARLY" | null };
  tool_used: { tool: NombreDeHerramienta };
}

export type NombreDeEvento = keyof EventosDeAnalitica;

type ArgsDelEvento<E extends NombreDeEvento> = EventosDeAnalitica[E] extends undefined
  ? [props?: undefined]
  : [props: EventosDeAnalitica[E]];

/** Ya se intentó iniciar (con o sin éxito): no se reintenta, para no repetir `init` ni un error. */
let iniciado = false;
let activo = false;
let idIdentificado: string | null = null;

function configurada(): { key: string; host: string } | null {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  if (!key) return null;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || POSTHOG_HOST_POR_DEFECTO;
  return { key, host };
}

/**
 * La URL con sólo origen, ruta y parámetros `utm_*` (campañas). Cualquier otro query —tokens de
 * confirmar correo/restablecer contraseña/portal, ids— y el hash se descartan. Si no es una URL, null.
 */
export function urlSinDatosSensibles(url: string, base?: string): string | null {
  try {
    const u = new URL(url, base ?? (typeof window === "undefined" ? undefined : window.location.origin));
    const limpia = new URL(u.origin + u.pathname);
    u.searchParams.forEach((valor, clave) => {
      if (clave.toLowerCase().startsWith("utm_")) limpia.searchParams.append(clave, valor);
    });
    return limpia.toString();
  } catch {
    return null;
  }
}

const CLAVE_DE_URL = /url|referrer/i;
/** Valor que PostHog usa para "sin referrer": no es una ruta relativa, se deja tal cual. */
const REFERRER_DIRECTO = "$direct";

function limpiarUrls(props: Record<string, unknown> | undefined): void {
  if (!props) return;
  for (const [clave, valor] of Object.entries(props)) {
    if (CLAVE_DE_URL.test(clave) && typeof valor === "string") {
      if (valor === REFERRER_DIRECTO) continue;
      // Una URL que no se puede leer se quita antes que arriesgar un token.
      props[clave] = urlSinDatosSensibles(valor) ?? undefined;
    }
  }
}

/**
 * Red de seguridad: PostHog agrega por su cuenta `$current_url`, `$referrer` y los `$initial_*` con la URL
 * completa del navegador en CADA evento (incluidos los de funnel). Se limpian todos antes de enviar.
 */
export function limpiarEvento(evento: CaptureResult | null): CaptureResult | null {
  if (!evento) return evento;
  limpiarUrls(evento.properties);
  // PostHog también anida `$set`/`$set_once` dentro de `properties` (ahí viajan los `$initial_*`).
  limpiarUrls(evento.properties?.$set as Record<string, unknown> | undefined);
  limpiarUrls(evento.properties?.$set_once as Record<string, unknown> | undefined);
  limpiarUrls(evento.$set as Record<string, unknown> | undefined);
  limpiarUrls(evento.$set_once as Record<string, unknown> | undefined);
  return evento;
}

/** ¿PostHog está encendido? Inicia perezosamente (idempotente). Sólo true en el browser con key. */
function cliente(): typeof posthog | null {
  if (typeof window === "undefined") return null;
  if (iniciado) return activo ? posthog : null;
  const config = configurada();
  if (!config) return null;
  iniciado = true;
  try {
    posthog.init(config.key, {
      api_host: config.host,
      // Los pageviews los manda `PostHogProvider` con la URL ya limpia, una por cambio de ruta.
      capture_pageview: false,
      capture_pageleave: false,
      autocapture: false,
      disable_session_recording: true,
      capture_dead_clicks: false,
      capture_heatmaps: false,
      capture_exceptions: false,
      capture_performance: false,
      advanced_disable_flags: true,
      disable_surveys: true,
      person_profiles: "identified_only",
      before_send: limpiarEvento,
    });
    activo = true;
  } catch {
    return null;
  }
  return posthog;
}

function seguro(accion: (ph: typeof posthog) => void): void {
  try {
    const ph = cliente();
    if (ph) accion(ph);
  } catch {
    // La analítica nunca puede romper ni cambiar el comportamiento de la pantalla.
  }
}

/** Inicializa PostHog si hay key y estamos en el browser. Devuelve si quedó activo. */
export function initAnalytics(): boolean {
  try {
    return cliente() !== null;
  } catch {
    return false;
  }
}

/** `$pageview` con la URL sin datos sensibles (ver `urlSinDatosSensibles`). */
export function trackPageview(url?: string): void {
  seguro((ph) => {
    const actual = typeof window === "undefined" ? null : window.location.href;
    const limpia = urlSinDatosSensibles(url ?? actual ?? "");
    if (!limpia) return;
    ph.capture("$pageview", { $current_url: limpia });
  });
}

/** Identifica con el id interno del usuario, sin correo, nombre ni otras propiedades. No repite el mismo id. */
export function identifyUser(userId: number | string): void {
  const id = String(userId);
  if (!id || id === idIdentificado) return;
  seguro((ph) => {
    ph.identify(id);
    idIdentificado = id;
  });
}

/** Al cerrar sesión: nuevo id anónimo. Sólo si había alguien identificado (no rompe el funnel anónimo). */
export function resetAnalytics(): void {
  if (idIdentificado === null) return;
  idIdentificado = null;
  seguro((ph) => ph.reset());
}

/** Un evento de funnel tipado. Sólo viajan las propiedades primitivas declaradas en `EventosDeAnalitica`. */
export function track<E extends NombreDeEvento>(evento: E, ...[props]: ArgsDelEvento<E>): void {
  seguro((ph) => {
    const limpias: Record<string, string | number | boolean | null> = {};
    for (const [clave, valor] of Object.entries(props ?? {})) {
      if (valor === null || ["string", "number", "boolean"].includes(typeof valor)) limpias[clave] = valor as never;
    }
    ph.capture(evento, limpias);
  });
}
