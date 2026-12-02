import {
  describirPeriodo, formatearArs, formatearDinero, formatearInstante, formatearMes, formatearNumero,
  formatearPromedio, formatearTasa, formatearUsd, suscripcionesProUltra,
} from "@/lib/admin-metricas";

describe("formatos de las métricas", () => {
  it("null, ausente y no finito se dicen «—»", () => {
    for (const f of [formatearNumero, formatearPromedio, formatearTasa, formatearArs, formatearUsd]) {
      expect(f(null)).toBe("—");
      expect(f(undefined)).toBe("—");
      expect(f(Number.NaN)).toBe("—");
    }
    expect(formatearDinero(null, "ARS")).toBe("—");
    expect(formatearInstante(null)).toBe("—");
    expect(formatearInstante("no es una fecha")).toBe("—");
    expect(formatearMes(null)).toBe("—");
  });

  it("el cero es un dato, no un faltante", () => {
    expect(formatearNumero(0)).toBe("0");
    expect(formatearTasa(0)).toBe("0%");
  });

  it("rate es fracción: 0.4 => 40%", () => {
    expect(formatearTasa(0.4)).toBe("40%");
    expect(formatearTasa(0.3333)).toBe("33,3%");
  });

  it("números y promedios con formato argentino", () => {
    expect(formatearNumero(1234)).toBe("1.234");
    expect(formatearPromedio(2.31)).toBe("2,31");
  });

  it("pesos sin decimales y dólares con hasta 4", () => {
    expect(formatearArs(412500)).toBe("$ 412.500");
    expect(formatearUsd(1.2345)).toBe("US$ 1,2345");
    expect(formatearUsd(10)).toBe("US$ 10,00");
    expect(formatearDinero(215000, "ARS")).toBe("$ 215.000");
    expect(formatearDinero(3, "USD")).toBe("US$ 3,00");
    expect(formatearDinero(5, "EUR")).toBe("EUR 5");
  });

  it("las fechas se muestran en hora de Buenos Aires", () => {
    expect(formatearInstante("2026-12-02T15:00:00Z")).toBe("02/12/2026 12:00");
    expect(formatearInstante("2026-12-02T02:30:00Z")).toBe("01/12/2026 23:30");
    expect(formatearMes("2026-12-01")).toBe("diciembre 2026");
  });

  it("el rango «all» es todo el historial", () => {
    expect(describirPeriodo({ range: "all", from: null, to: "2026-12-02T15:00:00Z" })).toBe("Todo el historial");
    expect(describirPeriodo({ range: "30d", from: "2026-11-02T15:00:00Z", to: "2026-12-02T15:00:00Z" })).toBe("02/11/2026 12:00 – 02/12/2026 12:00");
  });

  it("suscripciones Pro + Ultra suma los dos planes, y sin datos no hay dato", () => {
    expect(suscripcionesProUltra({ BASIC: 100, PRO: 15, ULTRA: 5 })).toBe(20);
    expect(suscripcionesProUltra({ PRO: 3 })).toBe(3);
    expect(suscripcionesProUltra({ PRO: null, ULTRA: null })).toBeNull();
    expect(suscripcionesProUltra(undefined)).toBeNull();
  });
});
