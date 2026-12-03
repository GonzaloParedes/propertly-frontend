import type { CaptureResult } from "posthog-js";

const ph = vi.hoisted(() => ({ init: vi.fn(), capture: vi.fn(), identify: vi.fn(), reset: vi.fn() }));
vi.mock("posthog-js", () => ({ default: ph }));

type Analytics = typeof import("@/lib/analytics");

// El módulo guarda estado (iniciado, id identificado): cada test lo carga limpio.
async function cargar(env: { key?: string; host?: string } = { key: "phc_test_dummy" }): Promise<Analytics> {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", env.key ?? "");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", env.host ?? "");
  return import("@/lib/analytics");
}

beforeEach(() => {
  Object.values(ph).forEach((fn) => fn.mockReset());
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sin key: todo es no-op", () => {
  it.each([undefined, "", "   "])("con key %j no inicializa ni envía nada, y ningún helper tira", async (key) => {
    const a = await cargar({ key });
    expect(a.initAnalytics()).toBe(false);
    expect(() => {
      a.trackPageview("http://localhost/x");
      a.identifyUser(7);
      a.resetAnalytics();
      a.track("user_registered");
      a.track("tool_used", { tool: "bcra" });
    }).not.toThrow();
    expect(ph.init).not.toHaveBeenCalled();
    expect(ph.capture).not.toHaveBeenCalled();
    expect(ph.identify).not.toHaveBeenCalled();
    expect(ph.reset).not.toHaveBeenCalled();
  });
});

describe("inicialización", () => {
  it("con key inicializa una sola vez, con el host por defecto y la privacidad cerrada", async () => {
    const a = await cargar({ key: "  phc_test_dummy  " });
    expect(a.initAnalytics()).toBe(true);
    a.initAnalytics();
    a.track("email_verified");
    expect(ph.init).toHaveBeenCalledTimes(1);
    const [key, config] = ph.init.mock.calls[0];
    expect(key).toBe("phc_test_dummy");
    expect(config).toMatchObject({
      api_host: "https://us.i.posthog.com",
      capture_pageview: false,
      autocapture: false,
      disable_session_recording: true,
      advanced_disable_flags: true,
      capture_performance: false,
      person_profiles: "identified_only",
    });
  });

  it("respeta NEXT_PUBLIC_POSTHOG_HOST", async () => {
    const a = await cargar({ key: "phc_test_dummy", host: "https://eu.i.posthog.com" });
    a.initAnalytics();
    expect(ph.init.mock.calls[0][1]).toMatchObject({ api_host: "https://eu.i.posthog.com" });
  });

  it("si posthog.init tira, no rompe y queda apagado", async () => {
    ph.init.mockImplementation(() => { throw new Error("boom"); });
    const a = await cargar();
    expect(a.initAnalytics()).toBe(false);
    expect(() => a.track("user_registered")).not.toThrow();
    expect(ph.capture).not.toHaveBeenCalled();
  });

  it("no inicializa en el server (sin window)", async () => {
    const a = await cargar();
    vi.stubGlobal("window", undefined);
    try {
      expect(a.initAnalytics()).toBe(false);
      expect(() => a.track("user_registered")).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(ph.init).not.toHaveBeenCalled();
  });
});

describe("urlSinDatosSensibles", () => {
  it("saca tokens y otros query params y el hash, y conserva utm_*", async () => {
    const { urlSinDatosSensibles } = await cargar();
    expect(urlSinDatosSensibles("/confirmar-correo?token=SECRETO#x", "https://app.test")).toBe("https://app.test/confirmar-correo");
    expect(urlSinDatosSensibles("https://app.test/precios?plan=PRO&utm_source=ig&utm_campaign=a&token=T")).toBe(
      "https://app.test/precios?utm_source=ig&utm_campaign=a",
    );
    expect(urlSinDatosSensibles("http://[")).toBeNull();
  });

  it("limpia hash y token de una URL con ?token=, #hash y utm_*", async () => {
    const { urlSinDatosSensibles } = await cargar();
    expect(urlSinDatosSensibles("https://app.test/restablecer-contrasena?token=RESETTOKEN123&utm_source=qa#frag")).toBe(
      "https://app.test/restablecer-contrasena?utm_source=qa",
    );
  });
});

describe("trackPageview", () => {
  it("envía $pageview con la URL limpia", async () => {
    const a = await cargar();
    a.trackPageview("https://app.test/restablecer-contrasena?token=SECRETO&utm_medium=mail");
    expect(ph.capture).toHaveBeenCalledWith("$pageview", { $current_url: "https://app.test/restablecer-contrasena?utm_medium=mail" });
  });

  it("sin argumento usa la URL actual, también limpia", async () => {
    const a = await cargar();
    window.history.pushState({}, "", "/confirmar-correo?token=SECRETO");
    a.trackPageview();
    const [, props] = ph.capture.mock.calls[0];
    expect(props.$current_url).toMatch(/\/confirmar-correo$/);
    window.history.pushState({}, "", "/");
  });
});

describe("before_send", () => {
  it("limpia $current_url, $referrer y los $initial_* de cualquier evento, incluidos $set/$set_once", async () => {
    const a = await cargar();
    a.initAnalytics();
    const { before_send } = ph.init.mock.calls[0][1] as { before_send: (e: CaptureResult | null) => CaptureResult | null };
    const evento = {
      uuid: "1", event: "email_verified",
      properties: { $current_url: "https://app.test/confirmar-correo?token=SECRETO", $referrer: "https://app.test/x?token=OTRO", otra: "no-url?token=1" },
      $set_once: { $initial_current_url: "https://app.test/restablecer-contrasena?token=ZZZ" },
    } as unknown as CaptureResult;
    const salida = before_send(evento)!;
    expect(JSON.stringify(salida)).not.toMatch(/SECRETO|OTRO|ZZZ/);
    expect(salida.properties.$current_url).toBe("https://app.test/confirmar-correo");
    expect(salida.properties.otra).toBe("no-url?token=1");
    expect(before_send(null)).toBeNull();
  });

  const URL_SENSIBLE = "https://app.test/restablecer-contrasena?token=RESETTOKEN123&utm_source=qa#frag";
  const URL_LIMPIA = "https://app.test/restablecer-contrasena?utm_source=qa";

  async function obtenerBeforeSend() {
    const a = await cargar();
    a.initAnalytics();
    return (ph.init.mock.calls[0][1] as { before_send: (e: CaptureResult | null) => CaptureResult | null }).before_send;
  }

  it("limpia $initial_current_url/$initial_referrer en properties, properties.$set_once, properties.$set y top-level", async () => {
    const before_send = await obtenerBeforeSend();
    const evento = {
      uuid: "1", event: "$pageview",
      properties: {
        $initial_current_url: URL_SENSIBLE,
        $initial_referrer: URL_SENSIBLE,
        $set_once: { $initial_current_url: URL_SENSIBLE, $initial_referrer: URL_SENSIBLE },
        $set: { $current_url: URL_SENSIBLE },
      },
      $set: { $current_url: URL_SENSIBLE },
      $set_once: { $initial_current_url: URL_SENSIBLE, $initial_referrer: URL_SENSIBLE },
    } as unknown as CaptureResult;
    const salida = before_send(evento)!;
    const json = JSON.stringify(salida);
    expect(json).not.toMatch(/RESETTOKEN123|frag|token/);
    const props = salida.properties as Record<string, Record<string, string> & string>;
    expect(props.$initial_current_url).toBe(URL_LIMPIA);
    expect(props.$initial_referrer).toBe(URL_LIMPIA);
    expect(props.$set_once.$initial_current_url).toBe(URL_LIMPIA);
    expect(props.$set_once.$initial_referrer).toBe(URL_LIMPIA);
    expect(props.$set.$current_url).toBe(URL_LIMPIA);
    expect(salida.$set_once!.$initial_current_url).toBe(URL_LIMPIA);
    expect(salida.$set_once!.$initial_referrer).toBe(URL_LIMPIA);
  });

  it('deja "$direct" intacto en $referrer, $initial_referrer y properties.$set_once.$initial_referrer', async () => {
    const before_send = await obtenerBeforeSend();
    const evento = {
      uuid: "1", event: "$pageview",
      properties: {
        $referrer: "$direct",
        $initial_referrer: "$direct",
        $set_once: { $initial_referrer: "$direct" },
      },
      $set_once: { $initial_referrer: "$direct" },
    } as unknown as CaptureResult;
    const salida = before_send(evento)!;
    const props = salida.properties as Record<string, unknown>;
    expect(props.$referrer).toBe("$direct");
    expect(props.$initial_referrer).toBe("$direct");
    expect((props.$set_once as Record<string, unknown>).$initial_referrer).toBe("$direct");
    expect(salida.$set_once!.$initial_referrer).toBe("$direct");
    expect(JSON.stringify(salida)).not.toMatch(/http/);
  });
});

describe("identity", () => {
  it("identifica con el id como string y sin propiedades, una vez por id", async () => {
    const a = await cargar();
    a.identifyUser(42);
    a.identifyUser(42);
    expect(ph.identify).toHaveBeenCalledTimes(1);
    expect(ph.identify).toHaveBeenCalledWith("42");
    a.identifyUser(43);
    expect(ph.identify).toHaveBeenCalledTimes(2);
  });

  it("reset sólo después de identificar, y deja volver a identificar al mismo id", async () => {
    const a = await cargar();
    a.resetAnalytics();
    expect(ph.reset).not.toHaveBeenCalled();
    a.identifyUser(42);
    a.resetAnalytics();
    expect(ph.reset).toHaveBeenCalledTimes(1);
    a.identifyUser(42);
    expect(ph.identify).toHaveBeenCalledTimes(2);
  });

  it("si identify tira no rompe", async () => {
    ph.identify.mockImplementation(() => { throw new Error("boom"); });
    const a = await cargar();
    expect(() => a.identifyUser(1)).not.toThrow();
  });
});

describe("eventos de funnel", () => {
  const PII = /@|dni|cuit|password|contrase|\d{7,}|nombre|apellido|amount|monto|email|mail/i;

  it("envían nombre y sólo metadata no sensible", async () => {
    const a = await cargar();
    a.track("user_registered");
    a.track("email_verified");
    a.track("property_created");
    a.track("contract_created");
    a.track("subscription_started", { plan: "ULTRA", billing_period: "YEARLY" });
    a.track("subscription_started", { plan: "PRO", trial: true });
    a.track("subscription_activated", { plan: "PRO", billing_period: "MONTHLY" });
    a.track("tool_used", { tool: "calculadora" });

    const llamadas = ph.capture.mock.calls;
    expect(llamadas.map(([n]) => n)).toEqual([
      "user_registered", "email_verified", "property_created", "contract_created",
      "subscription_started", "subscription_started", "subscription_activated", "tool_used",
    ]);
    expect(llamadas[4][1]).toEqual({ plan: "ULTRA", billing_period: "YEARLY" });
    expect(llamadas[7][1]).toEqual({ tool: "calculadora" });
    for (const [, props] of llamadas) expect(JSON.stringify(props)).not.toMatch(PII);
  });

  it("descarta propiedades que no sean primitivas (un objeto con datos no viaja)", async () => {
    const a = await cargar();
    (a.track as (e: string, p: unknown) => void)("tool_used", { tool: "bcra", extra: { email: "a@b.com" } });
    expect(ph.capture).toHaveBeenCalledWith("tool_used", { tool: "bcra" });
  });

  it("si capture tira, el track no tira", async () => {
    ph.capture.mockImplementation(() => { throw new Error("boom"); });
    const a = await cargar();
    expect(() => a.track("user_registered")).not.toThrow();
  });
});
