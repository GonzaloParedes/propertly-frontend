import {
  comoSeActualiza,
  condicionesComerciales,
  descripcionDocumento,
  formatearImporte,
  historialDeAumentos,
  proximaActualizacion,
  textoDeProximaActualizacion,
  vigenciaEnFechas,
} from "@/lib/contrato-detalle";
import type { ContractResponse } from "@/lib/backend-types";

const CONTRATO: ContractResponse = {
  id: 100,
  property: {
    id: 10,
    street: "Av. Rivadavia",
    number: "2340",
    city: "CABA",
    province: "CABA",
    latitude: -34.6037, longitude: -58.3816, category: "APARTMENT",
  },
  tenant: {
    id: 1,
    firstName: "Jorge",
    lastName: "Paletta",
    taxId: "20224567899",
    email: "jorge@ejemplo.com",
    phoneNumber: "+5491144552210",
  },
  initialRentAmount: 400000,
  startDate: "2025-03-01",
  termMonths: 36,
  dueDay: 10,
  endDate: "2028-02-29",
  status: "ACTIVE",
  incrementMethod: "FIXED_PERCENTAGE",
  incrementFrequencyMonths: 3,
  incrementValue: 8,
  currentRent: 478691,
  tenantNotificationsEnabled: true,
};

describe("formatearImporte", () => {
  it("sin moneda son pesos", () => {
    expect(formatearImporte(478691, undefined)).toBe("$ 478.691");
  });

  it("respeta la moneda del contrato", () => {
    expect(formatearImporte(1200, "USD")).toBe("US$ 1.200");
  });
});

// --- Vigencia ---

describe("vigenciaEnFechas", () => {
  // En fechas y no en meses: `termMonths` queda corto en contratos renegociados.
  it("dice el período en fechas", () => {
    expect(vigenciaEnFechas(CONTRATO)).toBe("del 01/03/2025 al 29/02/2028");
  });

  it("cuando terminó antes, manda la fecha real y se aclara la prevista", () => {
    const terminado = { ...CONTRATO, status: "TERMINATED" as const, actualEndDate: "2027-06-30" };
    expect(vigenciaEnFechas(terminado)).toBe(
      "del 01/03/2025 al 30/06/2027 · terminó antes del 29/02/2028 previsto"
    );
  });

  it("si la fecha real coincide con la prevista, no aclara nada", () => {
    expect(vigenciaEnFechas({ ...CONTRATO, actualEndDate: "2028-02-29" })).toBe(
      "del 01/03/2025 al 29/02/2028"
    );
  });
});

// --- Próxima actualización ---

describe("proximaActualizacion", () => {
  it("devuelve fecha e importe cuando los dos vienen", () => {
    const r = proximaActualizacion({
      ...CONTRATO,
      nextIncrementDate: "2026-11-01",
      nextIncrementRent: 517000,
    });
    expect(r).toEqual({ fecha: "01/11/2026", importe: "$ 517.000" });
  });

  it("sin importe devuelve sólo la fecha: el índice todavía no se publicó", () => {
    const r = proximaActualizacion({ ...CONTRATO, nextIncrementDate: "2026-11-01" });
    expect(r).toEqual({ fecha: "01/11/2026", importe: null });
  });

  it("sin fecha no hay hito que mostrar", () => {
    expect(proximaActualizacion(CONTRATO)).toBeNull();
  });

  it("sin importe dice «A definir», no la frase de frecuencia", () => {
    const r = proximaActualizacion({ ...CONTRATO, nextIncrementDate: "2026-11-01" });
    expect(textoDeProximaActualizacion(r!)).toBe("01/11/2026 · A definir");
  });

  it("con importe muestra fecha e importe", () => {
    const r = proximaActualizacion({
      ...CONTRATO,
      nextIncrementDate: "2026-11-01",
      nextIncrementRent: 517000,
    });
    expect(textoDeProximaActualizacion(r!)).toBe("01/11/2026 · $ 517.000");
  });
});

describe("comoSeActualiza", () => {
  it("por porcentaje", () => {
    expect(comoSeActualiza(CONTRATO)).toBe("Sube 8 % cada 3 meses");
  });

  it("por índice", () => {
    const porIndice = {
      ...CONTRATO,
      incrementMethod: "INDEX" as const,
      incrementIndexName: "ICL",
      incrementFrequencyMonths: 6,
      incrementValue: undefined,
    };
    expect(comoSeActualiza(porIndice)).toBe("Ajusta por ICL cada 6 meses");
  });

  it("por monto fijo, en la moneda del contrato", () => {
    const porMonto = {
      ...CONTRATO,
      incrementMethod: "FIXED_AMOUNT" as const,
      incrementValue: 35000,
    };
    expect(comoSeActualiza(porMonto)).toBe("Sube $ 35.000 cada 3 meses");
  });

  it("un solo mes se dice en singular", () => {
    expect(comoSeActualiza({ ...CONTRATO, incrementFrequencyMonths: 1 })).toContain("cada 1 mes");
  });
});

// --- Condiciones comerciales ---

describe("condicionesComerciales", () => {
  it("un contrato sin condiciones cargadas no devuelve ninguna", () => {
    expect(condicionesComerciales(CONTRATO)).toEqual([]);
  });

  it("el depósito es sólo su monto", () => {
    const c = condicionesComerciales({ ...CONTRATO, depositAmount: 478691 });
    expect(c).toContainEqual({ etiqueta: "Depósito", valor: "$ 478.691" });
  });

  describe("garantías", () => {
    const garantias = (guarantees: ContractResponse["guarantees"]) =>
      condicionesComerciales({ ...CONTRATO, guarantees }).filter((c) => c.etiqueta.startsWith("Garantía"));

    it("un seguro de caución dice la aseguradora y la póliza", () => {
      expect(garantias([{ type: "SURETY_INSURANCE", insurerName: "Aseguradora Sur", policyNumber: "4411" }])).toEqual([
        { etiqueta: "Garantía", valor: "Seguro de caución: Aseguradora Sur, póliza 4411" },
      ]);
    });

    it("una garantía propietaria dice de quién es la propiedad, dónde y su matrícula", () => {
      expect(garantias([{ type: "PROPERTY", fullName: "Ana Gómez", propertyAddress: "Av. Rivadavia 1234", propertyRegistry: "15-1234" }])).toEqual([
        { etiqueta: "Garantía", valor: "Garantía propietaria de Ana Gómez: Av. Rivadavia 1234, matrícula 15-1234" },
      ]);
    });

    it("con varias, las numera", () => {
      const c = garantias([
        { type: "PERSONAL", fullName: "Ana Gómez" },
        { type: "SURETY_INSURANCE", insurerName: "Aseguradora Sur" },
      ]);
      expect(c.map((x) => x.etiqueta)).toEqual(["Garantía 1", "Garantía 2"]);
    });

    it("sin garantías no hay línea", () => {
      expect(garantias(undefined)).toEqual([]);
      expect(garantias([])).toEqual([]);
    });
  });

  it("la comisión dice quién la paga", () => {
    const c = condicionesComerciales({
      ...CONTRATO,
      commissionPercent: 5,
      commissionPayer: "TENANT",
    });
    expect(c).toContainEqual({ etiqueta: "Comisión", valor: "5 % · la paga el inquilino" });
  });

  describe("punitorios", () => {
    const punitorios = (over: Partial<ContractResponse>) =>
      condicionesComerciales({ ...CONTRATO, ...over }).find((c) => c.etiqueta === "Punitorios")?.valor;

    it("un porcentaje por día cuenta los días de gracia como atraso aparte", () => {
      expect(punitorios({ lateFeeMethod: "PERCENT_PER_DAY", lateFeeValue: 0.5, lateFeeGraceDays: 5 })).toBe(
        "0,5 % diario sobre la cuota, desde el día 6 de atraso"
      );
    });

    it("la tasa mensual y la anual aclaran que se cobra por día", () => {
      expect(punitorios({ lateFeeMethod: "PERCENT_PER_MONTH", lateFeeValue: 5, lateFeeGraceDays: 0 })).toBe(
        "5 % mensual, cobrado por día de atraso, desde el día 1 de atraso"
      );
      expect(punitorios({ lateFeeMethod: "PERCENT_PER_YEAR", lateFeeValue: 60, lateFeeGraceDays: 3 })).toBe(
        "60 % anual, cobrado por día de atraso, desde el día 4 de atraso"
      );
    });

    it("un monto fijo por día y una multa única llevan la moneda del contrato", () => {
      expect(punitorios({ lateFeeMethod: "FIXED_PER_DAY", lateFeeValue: 5000, lateFeeGraceDays: 2 })).toBe(
        "$ 5.000 por cada día de atraso, desde el día 3 de atraso"
      );
      expect(
        punitorios({ lateFeeMethod: "FIXED_ONCE", lateFeeValue: 20000, currency: "USD" })
      ).toBe("Multa única de US$ 20.000, desde el día 1 de atraso");
    });

    it("sin método no hay línea de punitorios", () => {
      expect(punitorios({ lateFeeValue: 2, lateFeeGraceDays: 5 })).toBeUndefined();
    });
  });

  // Un `false` cargado sí es una decisión; un campo vacío no.
  it("la renovación se muestra tanto si es sí como si es no", () => {
    expect(condicionesComerciales({ ...CONTRATO, autoRenewal: false })).toContainEqual({
      etiqueta: "Renovación",
      valor: "No se renueva automáticamente",
    });
    expect(condicionesComerciales({ ...CONTRATO, autoRenewal: true })).toContainEqual({
      etiqueta: "Renovación",
      valor: "Automática",
    });
  });

  it("la moneda sólo aparece si no es la de siempre, y va primero", () => {
    expect(condicionesComerciales({ ...CONTRATO, currency: "ARS" })).toEqual([]);
    const enDolares = condicionesComerciales({ ...CONTRATO, currency: "USD", depositAmount: 1200 });
    expect(enDolares[0]).toEqual({ etiqueta: "Moneda", valor: "Dólares (USD)" });
    expect(enDolares[1].valor).toContain("US$ 1.200");
  });

  it("el depósito se muestra en su propia moneda, no en la del alquiler", () => {
    const c = condicionesComerciales({ ...CONTRATO, currency: "ARS", depositAmount: 1000, depositCurrency: "USD" });
    expect(c).toEqual([{ etiqueta: "Depósito", valor: "US$ 1.000" }]);
    const alReves = condicionesComerciales({ ...CONTRATO, currency: "USD", depositAmount: 450000, depositCurrency: "ARS" });
    expect(alReves.find((x) => x.etiqueta === "Depósito")?.valor).toBe("$ 450.000");
  });

  it("un contrato sin moneda de depósito (respuesta vieja) usa la del contrato", () => {
    const c = condicionesComerciales({ ...CONTRATO, currency: "USD", depositAmount: 1200, depositCurrency: null });
    expect(c.find((x) => x.etiqueta === "Depósito")?.valor).toBe("US$ 1.200");
  });
});

// --- Historial ---

describe("historialDeAumentos", () => {
  it("los ordena del más reciente al más viejo", () => {
    const r = historialDeAumentos(
      [
        { periodNumber: 1, appliedAt: "2025-06-01", sourceValue: 8, resultingRent: 432000 },
        { periodNumber: 2, appliedAt: "2025-09-01", sourceValue: 8, resultingRent: 466560 },
      ],
      undefined
    );
    expect(r.map((l) => l.fecha)).toEqual(["01/09/2025", "01/06/2025"]);
    expect(r[0].resultado).toBe("$ 466.560");
  });

  it("los de índice dicen qué período se usó", () => {
    const [linea] = historialDeAumentos(
      [
        {
          periodNumber: 1,
          appliedAt: "2025-06-01",
          sourceValue: 1.2,
          resultingRent: 432000,
          indexWindowStartPeriod: "2024-12-01",
          indexWindowEndPeriod: "2025-05-01",
        },
      ],
      undefined
    );
    expect(linea.ventana).toBe("índice de 01/12/2024 a 01/05/2025");
  });

  it("los de porcentaje no tienen ventana", () => {
    const [linea] = historialDeAumentos(
      [{ periodNumber: 1, appliedAt: "2025-06-01", sourceValue: 8, resultingRent: 432000 }],
      undefined
    );
    expect(linea.ventana).toBeNull();
  });

  it("sin aumentos devuelve una lista vacía", () => {
    expect(historialDeAumentos([], undefined)).toEqual([]);
  });
});

// --- Documento ---

describe("descripcionDocumento", () => {
  it("dice tipo, tamaño y fecha", () => {
    const c = {
      ...CONTRATO,
      documentContentType: "application/pdf",
      documentSizeBytes: 2_516_582,
      documentUploadedAt: "2025-03-01T10:00:00Z",
    };
    expect(descripcionDocumento(c)).toBe("PDF · 2,4 MB · cargado el 01/03/2025");
  });

  it("sin fecha omite esa parte en vez de inventarla", () => {
    const c = { ...CONTRATO, documentContentType: "application/pdf", documentSizeBytes: 2_516_582 };
    expect(descripcionDocumento(c)).toBe("PDF · 2,4 MB");
  });

  it("reconoce una imagen", () => {
    expect(descripcionDocumento({ ...CONTRATO, documentContentType: "image/jpeg" })).toBe("Imagen");
  });
});

describe("contrato sin ajuste (ALQ-188)", () => {
  const sinAjuste: ContractResponse = {
    ...CONTRATO,
    currency: "USD",
    incrementMethod: "NONE",
    incrementFrequencyMonths: undefined,
    incrementValue: undefined,
    nextIncrementDate: undefined,
    nextIncrementRent: undefined,
  };

  it("no tiene próxima actualización", () => {
    expect(proximaActualizacion(sinAjuste)).toBeNull();
    // Aunque llegara una fecha, un contrato sin ajuste no muestra el hito.
    expect(proximaActualizacion({ ...sinAjuste, nextIncrementDate: "2026-11-01" })).toBeNull();
  });

  it("dice que el monto queda fijo, sin hablar de frecuencia", () => {
    expect(comoSeActualiza(sinAjuste)).toBe("Sin ajuste: el monto queda fijo");
  });
});
