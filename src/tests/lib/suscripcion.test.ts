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
  costoDelPlan,
  planesORespaldo,
  PLANES_DE_RESPALDO,
  recomendarPlan,
  porcentajeDeUso,
  sumarDias,
  textoDeDiasRestantes,
} from "@/lib/suscripcion";
import { SUB_BASIC, PLANES_API, SUB_PRO, SUB_ULTRA } from "@/tests/suscripcion-datos";

const [BASIC, PRO, ULTRA] = PLANES_API;
const HOY = new Date("2026-11-30T15:00:00Z");

describe("costoDelPlan", () => {
  it("Basic y Pro cuestan su precio fijo, sin importar cuántos contratos tenga", () => {
    expect(costoDelPlan(BASIC, "MONTHLY", 2)).toBe(0);
    expect(costoDelPlan(PRO, "MONTHLY", 3)).toBe(15000);
    expect(costoDelPlan(PRO, "YEARLY", 10)).toBe(150000);
  });

  it("Ultra suma $5.000 por mes por cada contrato por encima de los 20 incluidos", () => {
    expect(costoDelPlan(ULTRA, "MONTHLY", 12)).toBe(25000);
    expect(costoDelPlan(ULTRA, "MONTHLY", 20)).toBe(25000);
    expect(costoDelPlan(ULTRA, "MONTHLY", 23)).toBe(40000);
    expect(costoDelPlan(ULTRA, "YEARLY", 23)).toBe(400000);
  });
});

describe("recomendarPlan", () => {
  it("elige el plan más barato que admite los contratos", () => {
    expect(recomendarPlan(PLANES_API, 2, "MONTHLY").plan.code).toBe("BASIC");
    expect(recomendarPlan(PLANES_API, 3, "MONTHLY").plan.code).toBe("PRO");
    expect(recomendarPlan(PLANES_API, 10, "MONTHLY").plan.code).toBe("PRO");
    expect(recomendarPlan(PLANES_API, 11, "MONTHLY").plan.code).toBe("ULTRA");
  });

  it("a Ultra le cuenta los contratos de más y su costo", () => {
    expect(recomendarPlan(PLANES_API, 23, "MONTHLY")).toMatchObject({ demas: 3, costo: 40000 });
    expect(recomendarPlan(PLANES_API, 15, "MONTHLY")).toMatchObject({ demas: 0, costo: 25000 });
  });
});

describe("planesORespaldo", () => {
  it("un plan mal formado o ausente se reemplaza por el respaldo, plan por plan", () => {
    const planes = planesORespaldo([{ code: "PRO", includedContracts: 10 }, PLANES_API[0]]);
    expect(planes.map((p) => p.code)).toEqual(["BASIC", "PRO", "ULTRA"]);
    expect(planes[1]).toEqual(PLANES_DE_RESPALDO[1]);
  });

  it("el respaldo tiene los precios de ALQ-245", () => {
    expect(PLANES_DE_RESPALDO.map((p) => [p.code, p.monthly.baseAmount, p.yearly.baseAmount, p.monthly.extraContractAmount])).toEqual([
      ["BASIC", 0, 0, 0], ["PRO", 15000, 150000, 0], ["ULTRA", 25000, 250000, 5000],
    ]);
  });
});

describe("uso y días", () => {
  it("el porcentaje de uso queda entre 0 y 100", () => {
    expect(porcentajeDeUso(3, 10)).toBe(30);
    expect(porcentajeDeUso(6, 2)).toBe(100);
    expect(porcentajeDeUso(0, 0)).toBe(100);
  });

  it("está al límite cuando los activos alcanzan el tope", () => {
    expect(estaAlLimite({ ...SUB_BASIC, activeContracts: 2 })).toBe(true);
    expect(estaAlLimite(SUB_BASIC)).toBe(false);
  });

  it("Ultra no tiene tope: nunca está al límite", () => {
    expect(estaAlLimite({ ...SUB_ULTRA, activeContracts: 500 })).toBe(false);
  });

  it("cuenta los días de calendario hasta una fecha", () => {
    expect(diasHasta("2026-12-05", HOY)).toBe(5);
    expect(diasHasta("2026-11-30", HOY)).toBe(0);
    expect(diasHasta("2026-11-28", HOY)).toBe(-2);
  });

  it("los días de prueba no bajan de cero y sólo existen mientras se prueba", () => {
    expect(diasDePruebaRestantes({ ...SUB_PRO, status: "TRIALING", trialEndsAt: "2026-12-23" }, HOY)).toBe(23);
    expect(diasDePruebaRestantes({ ...SUB_PRO, status: "TRIALING", trialEndsAt: "2026-11-20" }, HOY)).toBe(0);
    expect(diasDePruebaRestantes(SUB_PRO, HOY)).toBeNull();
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
    expect(finDeLaGracia({ ...SUB_PRO, status: "PAST_DUE", pastDueSince: "2026-11-28" })).toBe("2026-12-05");
    expect(finDeLaGracia(SUB_PRO)).toBeNull();
  });
});

describe("avisoDePlan", () => {
  const enPrueba = (trialEndsAt: string) => ({ ...SUB_PRO, status: "TRIALING" as const, trialEndsAt, paymentMethodOnFile: false });

  it("avisa con la prueba a 7 días o menos", () => {
    expect(avisoDePlan(enPrueba("2026-12-07"), HOY)).toEqual({ tipo: "prueba", dias: 7, sinFormaDePago: true });
    expect(avisoDePlan(enPrueba("2026-12-05"), HOY)).toEqual({ tipo: "prueba", dias: 5, sinFormaDePago: true });
  });

  it("no avisa con la prueba a más de 7 días, ni en un plan normal", () => {
    expect(avisoDePlan(enPrueba("2026-12-08"), HOY)).toBeNull();
    expect(avisoDePlan(SUB_PRO, HOY)).toBeNull();
    expect(avisoDePlan(SUB_BASIC, HOY)).toBeNull();
  });

  it("avisa mientras se espera la confirmación de Mercado Pago", () => {
    expect(avisoDePlan({ ...SUB_PRO, status: "PENDING_PAYMENT" }, HOY)).toEqual({ tipo: "pendiente" });
  });

  it("avisa siempre con el pago en mora", () => {
    expect(avisoDePlan({ ...SUB_PRO, status: "PAST_DUE", pastDueSince: "2026-11-28" }, HOY)).toEqual({ tipo: "mora", hasta: "2026-12-05" });
  });
});

describe("errores del plan", () => {
  it("lee el límite, lo actual y el plan de las extensiones", () => {
    const err = new ApiError(409, "x", ERROR.PLAN_ACTIVE_CONTRACT_LIMIT_REACHED, null, { limit: 2, current: 2, plan: "BASIC" });
    expect(datosDelLimite(err)).toEqual({ limit: 2, current: 2, plan: "BASIC" });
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
    const fetchMock = responder(PLANES_API);
    await SuscripcionApi.planes();
    await SuscripcionApi.obtener();
    expect(fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`)).toEqual(["GET /plans", "GET /users/me/subscription"]);
  });

  it("la prueba empieza Pro salvo que se pida Ultra", async () => {
    const fetchMock = responder(SUB_PRO);
    await SuscripcionApi.iniciarPrueba();
    await SuscripcionApi.iniciarPrueba("ULTRA");
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body))).toEqual([{ plan: "PRO" }, { plan: "ULTRA" }]);
  });

  it("los planes que llegan mal formados se completan con el respaldo", async () => {
    responder([{ code: "ULTRA", nada: true }]);
    expect(await SuscripcionApi.planes()).toEqual([...PLANES_DE_RESPALDO]);
  });

  it("las acciones son POST con el header anti-CSRF", async () => {
    const fetchMock = responder(SUB_PRO);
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

  it("el checkout manda sólo el plan, el período y el token", async () => {
    const fetchMock = responder(SUB_PRO);
    await SuscripcionApi.pagar({ plan: "ULTRA", billingPeriod: "MONTHLY", paymentMethodToken: "mock_ok" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/users/me/subscription/checkout");
    expect(JSON.parse(init.body)).toEqual({ plan: "ULTRA", billingPeriod: "MONTHLY", paymentMethodToken: "mock_ok" });
  });
});
