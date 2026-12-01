import { ApiError } from "@/lib/api";
import { ERROR, copyDeError } from "@/lib/error-codes";
import {
  SuscripcionApi,
  avisoDePlan,
  datosDelLimite,
  diasDePruebaRestantes,
  diasHasta,
  estaAlLimite,
  finDeLaGracia,
  limiteConExtras,
  maximoDeExtras,
  porcentajeDeUso,
  sumarDias,
  textoDeDiasRestantes,
  totalDelPlan,
} from "@/lib/suscripcion";
import { GRATIS, PLANES, PROPIETARIO } from "@/tests/suscripcion-datos";

const [, OWNER, AGENCY] = PLANES;
const HOY = new Date("2026-11-30T15:00:00Z");

describe("totalDelPlan", () => {
  it("suma el precio base y los extra del período elegido", () => {
    expect(totalDelPlan(OWNER, "MONTHLY", 0)).toBe(15000);
    expect(totalDelPlan(OWNER, "MONTHLY", 2)).toBe(19000);
    expect(totalDelPlan(OWNER, "YEARLY", 0)).toBe(150000);
  });

  it("el límite del checkout son los incluidos más los extra", () => {
    expect(limiteConExtras(OWNER, 2)).toBe(12);
  });
});

describe("maximoDeExtras", () => {
  it("no pasa de 15 ni de lo que permite el plan", () => {
    expect(maximoDeExtras(OWNER)).toBe(15);
    expect(maximoDeExtras({ ...OWNER, maxContracts: 12 })).toBe(2);
    expect(maximoDeExtras(AGENCY)).toBe(15);
  });
});

describe("uso y días", () => {
  it("el porcentaje de uso queda entre 0 y 100", () => {
    expect(porcentajeDeUso(3, 10)).toBe(30);
    expect(porcentajeDeUso(6, 2)).toBe(100);
    expect(porcentajeDeUso(0, 0)).toBe(100);
  });

  it("está al límite cuando los activos alcanzan el tope", () => {
    expect(estaAlLimite({ ...GRATIS, activeContracts: 2 })).toBe(true);
    expect(estaAlLimite(GRATIS)).toBe(false);
  });

  it("cuenta los días de calendario hasta una fecha", () => {
    expect(diasHasta("2026-12-05", HOY)).toBe(5);
    expect(diasHasta("2026-11-30", HOY)).toBe(0);
    expect(diasHasta("2026-11-28", HOY)).toBe(-2);
  });

  it("los días de prueba no bajan de cero y sólo existen mientras se prueba", () => {
    expect(diasDePruebaRestantes({ ...PROPIETARIO, status: "TRIALING", trialEndsAt: "2026-12-23" }, HOY)).toBe(23);
    expect(diasDePruebaRestantes({ ...PROPIETARIO, status: "TRIALING", trialEndsAt: "2026-11-20" }, HOY)).toBe(0);
    expect(diasDePruebaRestantes(PROPIETARIO, HOY)).toBeNull();
  });

  it("dice los días en singular, plural y el último día", () => {
    expect(textoDeDiasRestantes(23)).toBe("quedan 23 días");
    expect(textoDeDiasRestantes(1)).toBe("queda 1 día");
    expect(textoDeDiasRestantes(0)).toBe("termina hoy");
  });

  it("suma días a una fecha sin correrla por la zona horaria", () => {
    expect(sumarDias("2026-12-28", 7)).toBe("2027-01-04");
  });

  it("la gracia de una mora termina 7 días después de la primera falla", () => {
    expect(finDeLaGracia({ ...PROPIETARIO, status: "PAST_DUE", pastDueSince: "2026-11-28" })).toBe("2026-12-05");
    expect(finDeLaGracia(PROPIETARIO)).toBeNull();
  });
});

describe("avisoDePlan", () => {
  const enPrueba = (trialEndsAt: string) => ({ ...PROPIETARIO, status: "TRIALING" as const, trialEndsAt });

  it("avisa con la prueba a 7 días o menos", () => {
    expect(avisoDePlan(enPrueba("2026-12-07"), HOY)).toEqual({ tipo: "prueba", dias: 7, sinFormaDePago: true });
    expect(avisoDePlan(enPrueba("2026-12-05"), HOY)).toEqual({ tipo: "prueba", dias: 5, sinFormaDePago: true });
  });

  it("no avisa con la prueba a más de 7 días, ni en un plan normal", () => {
    expect(avisoDePlan(enPrueba("2026-12-08"), HOY)).toBeNull();
    expect(avisoDePlan(PROPIETARIO, HOY)).toBeNull();
    expect(avisoDePlan(GRATIS, HOY)).toBeNull();
  });

  it("avisa siempre con el pago en mora", () => {
    expect(avisoDePlan({ ...PROPIETARIO, status: "PAST_DUE", pastDueSince: "2026-11-28" }, HOY)).toEqual({ tipo: "mora", hasta: "2026-12-05" });
  });
});

describe("errores del plan", () => {
  it("lee el límite, lo actual y el plan de las extensiones", () => {
    const err = new ApiError(409, "x", ERROR.PLAN_ACTIVE_CONTRACT_LIMIT_REACHED, null, { limit: 2, current: 2, plan: "FREE" });
    expect(datosDelLimite(err)).toEqual({ limit: 2, current: 2, plan: "FREE" });
    expect(datosDelLimite(new Error("otro"))).toEqual({ limit: null, current: null, plan: null });
  });

  it.each([
    [ERROR.PLAN_ACTIVE_CONTRACT_LIMIT_REACHED, "máximo de contratos activos"],
    [ERROR.TRIAL_NOT_AVAILABLE, "Ya usó la prueba gratis"],
    [ERROR.PLAN_NOT_AVAILABLE, "todavía no está disponible"],
    [ERROR.PAYMENT_DECLINED, "Se rechazó el pago"],
  ])("%s tiene copy en español", (type, fragmento) => {
    expect(copyDeError(new ApiError(409, "English detail", type))).toContain(fragmento);
  });
});

describe("cliente", () => {
  function responder(cuerpo: unknown) {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(cuerpo), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("lee los planes y la suscripción con GET", async () => {
    const fetchMock = responder(PLANES);
    await SuscripcionApi.planes();
    await SuscripcionApi.obtener();
    expect(fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`)).toEqual(["GET /plans", "GET /users/me/subscription"]);
  });

  it("las acciones son POST con el header anti-CSRF", async () => {
    const fetchMock = responder(PROPIETARIO);
    await SuscripcionApi.iniciarPrueba();
    await SuscripcionApi.cancelar();
    await SuscripcionApi.reanudar();
    expect(fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`)).toEqual([
      "POST /users/me/subscription/trial",
      "POST /users/me/subscription/cancel",
      "POST /users/me/subscription/resume",
    ]);
    for (const [, init] of fetchMock.mock.calls) expect(init.headers["X-Requested-With"]).toBe("XMLHttpRequest");
  });

  it("el checkout manda sólo el plan, el período, los extra y el token", async () => {
    const fetchMock = responder(PROPIETARIO);
    await SuscripcionApi.pagar({ plan: "OWNER", billingPeriod: "MONTHLY", extraContracts: 2, paymentMethodToken: "mock_ok" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/users/me/subscription/checkout");
    expect(JSON.parse(init.body)).toEqual({ plan: "OWNER", billingPeriod: "MONTHLY", extraContracts: 2, paymentMethodToken: "mock_ok" });
  });
});
