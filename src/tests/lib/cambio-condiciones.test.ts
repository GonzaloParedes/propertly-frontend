import {
  armarPedido,
  CAMBIO_YA_NO_PROGRAMADO,
  condicionesDelProgramado,
  condicionesIniciales,
  esCambioYaNoProgramado,
  leerAlquilerDelCampo,
  mensajeDeErrorDelCambio,
  mesDelCambio,
  mesesElegibles,
  mostrarAlquilerEnElCampo,
  programadoEditable,
  resumenDeCondiciones,
  validarCondiciones,
  type CondicionesNuevas,
} from "@/lib/cambio-condiciones";
import { ApiError, AuthExpiredError } from "@/lib/api";
import { ERROR } from "@/lib/error-codes";
import type { ContractResponse } from "@/lib/backend-types";

function contrato(extra: Partial<ContractResponse> = {}): ContractResponse {
  return {
    endDate: "2027-02-28",
    currentRent: 500000,
    dueDay: 5,
    incrementMethod: "FIXED_PERCENTAGE",
    incrementValue: 8,
    incrementFrequencyMonths: 3,
    ...extra,
  } as ContractResponse;
}

const validas: CondicionesNuevas = {
  mes: "2026-10-01",
  alquiler: "700000",
  diaVencimiento: 5,
  metodo: "FIXED_PERCENTAGE",
  porcentaje: "10",
  frecuencia: 6,
};

describe("mesesElegibles", () => {
  it("va del mes siguiente al último que el contrato factura", () => {
    const meses = mesesElegibles(contrato(), "2026-09-28");
    expect(meses[0]).toEqual({ valor: "2026-10-01", etiqueta: "octubre 2026" });
    expect(meses.at(-1)?.valor).toBe("2027-02-01");
    expect(meses).toHaveLength(5);
  });

  it("cruza el fin de año", () => {
    const meses = mesesElegibles(contrato({ endDate: "2027-01-31" }), "2026-12-10");
    expect(meses.map((m) => m.valor)).toEqual(["2027-01-01"]);
  });

  it("no ofrece nada si el contrato termina este mes", () => {
    expect(mesesElegibles(contrato({ endDate: "2026-09-30" }), "2026-09-28")).toEqual([]);
  });

  it("un contrato que termina el día 1 no factura ese mes", () => {
    const meses = mesesElegibles(contrato({ endDate: "2026-11-01" }), "2026-09-28");
    expect(meses.map((m) => m.valor)).toEqual(["2026-10-01"]);
  });
});

describe("condicionesDelProgramado", () => {
  const meses = mesesElegibles(contrato(), "2026-09-28");
  const programado = contrato({
    startDate: "2026-12-01",
    initialRentAmount: 650000,
    currentRent: 650000,
    dueDay: 12,
    incrementMethod: "INDEX",
    incrementIndexName: "IPC",
    incrementValue: undefined,
    incrementFrequencyMonths: 4,
  });

  it("parte del mes y el alquiler programados, no de lo que rige hoy", () => {
    expect(condicionesDelProgramado(programado, meses)).toEqual({
      mes: "2026-12-01",
      alquiler: "650000",
      diaVencimiento: 12,
      metodo: "IPC",
      porcentaje: "",
      frecuencia: 4,
    });
  });

  it("si el mes programado ya no es elegible, cae en el primero que sí", () => {
    const pasado = { ...programado, startDate: "2026-09-01" };
    expect(condicionesDelProgramado(pasado, meses).mes).toBe("2026-10-01");
  });

  // ALQ-37: guardar sin tocar nada no puede cambiar el monto programado.
  it("conserva los centavos del alquiler programado", () => {
    const conCentavos = { ...programado, initialRentAmount: 650000.5 };
    const c = condicionesDelProgramado(conCentavos, meses);
    expect(c.alquiler).toBe("650000.5");
    expect(armarPedido(c).rentBaseline).toBe(650000.5);
  });

  it("un alquiler con dos decimales va y vuelve igual", () => {
    const conCentavos = { ...programado, initialRentAmount: 123456.78 };
    const c = condicionesDelProgramado(conCentavos, meses);
    expect(armarPedido(c).rentBaseline).toBe(123456.78);
    expect(leerAlquilerDelCampo(mostrarAlquilerEnElCampo(c.alquiler))).toBe("123456.78");
  });

  it("precarga un porcentaje fijo", () => {
    const fijo = { ...programado, incrementMethod: "FIXED_PERCENTAGE" as const, incrementIndexName: undefined, incrementValue: 12.5, incrementFrequencyMonths: 3 };
    const c = condicionesDelProgramado(fijo, meses);
    expect(c).toMatchObject({ metodo: "FIXED_PERCENTAGE", porcentaje: "12.5", frecuencia: 3 });
    expect(armarPedido(c)).toMatchObject({ incrementMethod: "FIXED_PERCENTAGE", incrementValue: 12.5, incrementFrequencyMonths: 3 });
  });

  it("precarga un índice ICL y uno IPC sin porcentaje", () => {
    const icl = condicionesDelProgramado({ ...programado, incrementIndexName: "ICL" }, meses);
    expect(icl).toMatchObject({ metodo: "ICL", porcentaje: "" });
    const ipc = condicionesDelProgramado(programado, meses);
    expect(ipc).toMatchObject({ metodo: "IPC", porcentaje: "" });
    expect(armarPedido(ipc)).toMatchObject({ incrementMethod: "INDEX", incrementIndexName: "IPC" });
  });

  it("precarga «sin ajuste» y no manda frecuencia", () => {
    const sinAjuste = { ...programado, incrementMethod: "NONE" as const, incrementIndexName: undefined, incrementValue: undefined, incrementFrequencyMonths: undefined };
    const c = condicionesDelProgramado(sinAjuste, meses);
    expect(c).toMatchObject({ metodo: "NONE", porcentaje: "" });
    expect(armarPedido(c)).not.toHaveProperty("incrementFrequencyMonths");
  });
});

describe("programadoEditable", () => {
  const programado = (startDate: string) => contrato({ startDate });

  it("es editable cuando el mes del cambio es posterior al corriente", () => {
    expect(programadoEditable(programado("2026-12-01"), "2026-11-15")).toBe(true);
  });

  it("el último día del mes anterior todavía es editable", () => {
    expect(programadoEditable(programado("2026-12-01"), "2026-11-30")).toBe(true);
  });

  it("el primer día de su mes ya no es editable, aunque el job no lo haya activado", () => {
    expect(programadoEditable(programado("2026-12-01"), "2026-12-01")).toBe(false);
  });

  it("después de su mes tampoco, y el cambio de año no lo confunde", () => {
    expect(programadoEditable(programado("2026-12-01"), "2026-12-20")).toBe(false);
    expect(programadoEditable(programado("2026-12-01"), "2027-01-02")).toBe(false);
    expect(programadoEditable(programado("2027-01-01"), "2026-12-31")).toBe(true);
  });
});

describe("el alquiler en el campo", () => {
  it("muestra miles con punto y centavos con coma", () => {
    expect(mostrarAlquilerEnElCampo("")).toBe("");
    expect(mostrarAlquilerEnElCampo("700000")).toBe("700.000");
    expect(mostrarAlquilerEnElCampo("700000.5")).toBe("700.000,5");
    expect(mostrarAlquilerEnElCampo("700000.")).toBe("700.000,");
  });

  it("lee lo escrito: ignora los puntos, toma la coma como decimal y corta en dos decimales", () => {
    expect(leerAlquilerDelCampo("700.000")).toBe("700000");
    expect(leerAlquilerDelCampo("700.000,5")).toBe("700000.5");
    expect(leerAlquilerDelCampo("1.500.000,129")).toBe("1500000.12");
    expect(leerAlquilerDelCampo("abc")).toBe("");
  });
});

describe("mesDelCambio", () => {
  it("nombra sólo el mes si es de este año, y suma el año si no", () => {
    expect(mesDelCambio("2026-12-01", "2026-11-03")).toBe("diciembre");
    expect(mesDelCambio("2027-01-01", "2026-11-03")).toBe("enero 2027");
  });
});

describe("mensajeDeErrorDelCambio", () => {
  const api = (status: number, type: string | null) => new ApiError(status, "x", type);

  it("dice que la sesión expiró", () => {
    expect(mensajeDeErrorDelCambio(new AuthExpiredError(), "editar")).toMatch(/sesión expiró/);
  });

  it("explica la cuota ya paga al programar y al editar", () => {
    const e = api(409, ERROR.SCHEMA_CHANGE_OVER_PAID_INVOICE);
    expect(mensajeDeErrorDelCambio(e, "programar")).toMatch(/Hay una cuota ya paga desde ese mes/);
    expect(mensajeDeErrorDelCambio(e, "editar")).toMatch(/Hay una cuota ya paga desde ese mes/);
  });

  it("dice que ya hay un cambio programado", () => {
    expect(mensajeDeErrorDelCambio(api(409, ERROR.CONTRACT_ALREADY_HAS_SUCCESSOR), "programar")).toBe("Este contrato ya tiene un cambio programado.");
  });

  it("«no hay cambio programado» usa el mismo texto en las tres acciones", () => {
    const e = api(404, ERROR.SCHEDULED_SCHEMA_CHANGE_NOT_FOUND);
    for (const accion of ["programar", "editar", "cancelar"] as const) {
      expect(mensajeDeErrorDelCambio(e, accion)).toBe(CAMBIO_YA_NO_PROGRAMADO);
    }
    expect(CAMBIO_YA_NO_PROGRAMADO).toBe("Este cambio ya entró en vigencia o fue cancelado.");
  });

  it("un 400 de fechas cae en el mensaje general de la acción", () => {
    expect(mensajeDeErrorDelCambio(api(400, ERROR.EFFECTIVE_FROM_NOT_FUTURE), "programar")).toMatch(/no se pudo programar con esos datos/);
    expect(mensajeDeErrorDelCambio(api(400, null), "editar")).toMatch(/no se pudo guardar con esos datos/);
  });

  it("un error desconocido dice qué acción falló", () => {
    expect(mensajeDeErrorDelCambio(new Error("boom"), "programar")).toMatch(/No pudimos programar el cambio/);
    expect(mensajeDeErrorDelCambio(api(500, null), "editar")).toMatch(/No pudimos guardar el cambio/);
    expect(mensajeDeErrorDelCambio(api(500, null), "cancelar")).toMatch(/No pudimos cancelar el cambio/);
  });

  it("esCambioYaNoProgramado reconoce sólo ese tipo", () => {
    expect(esCambioYaNoProgramado(api(404, ERROR.SCHEDULED_SCHEMA_CHANGE_NOT_FOUND))).toBe(true);
    expect(esCambioYaNoProgramado(api(404, null))).toBe(false);
    expect(esCambioYaNoProgramado(new Error("x"))).toBe(false);
  });
});

describe("condicionesIniciales", () => {
  const meses = mesesElegibles(contrato(), "2026-09-28");

  it("parte de las condiciones actuales", () => {
    expect(condicionesIniciales(contrato(), meses)).toEqual({
      mes: "2026-10-01",
      alquiler: "500000",
      diaVencimiento: 5,
      metodo: "FIXED_PERCENTAGE",
      porcentaje: "8",
      frecuencia: 3,
    });
  });

  it("lee el índice cuando el contrato ajusta por índice", () => {
    const c = condicionesIniciales(
      contrato({ incrementMethod: "INDEX", incrementIndexName: "IPC", incrementValue: undefined }),
      meses
    );
    expect(c.metodo).toBe("IPC");
    expect(c.porcentaje).toBe("");
  });
});

describe("validarCondiciones", () => {
  const meses = mesesElegibles(contrato(), "2026-09-28");

  it("acepta condiciones completas", () => {
    expect(validarCondiciones(validas, meses)).toEqual({});
  });

  it("rechaza un mes fuera de la lista", () => {
    expect(validarCondiciones({ ...validas, mes: "2026-09-01" }, meses).mes).toBeDefined();
  });

  it("rechaza alquiler cero, día 31, frecuencia cero y porcentaje vacío", () => {
    const e = validarCondiciones(
      { ...validas, alquiler: "0", diaVencimiento: 31, frecuencia: 0, porcentaje: "" },
      meses
    );
    expect(Object.keys(e).sort()).toEqual(["alquiler", "diaVencimiento", "frecuencia", "porcentaje"]);
  });

  it("con índice no exige porcentaje", () => {
    expect(validarCondiciones({ ...validas, metodo: "ICL", porcentaje: "" }, meses)).toEqual({});
  });
});

describe("armarPedido", () => {
  it("con porcentaje manda el valor y no el índice", () => {
    expect(armarPedido(validas)).toEqual({
      effectiveFrom: "2026-10-01",
      rentBaseline: 700000,
      dueDay: 5,
      incrementMethod: "FIXED_PERCENTAGE",
      incrementFrequencyMonths: 6,
      incrementValue: 10,
    });
  });

  it("con índice manda el nombre y no el valor", () => {
    const pedido = armarPedido({ ...validas, metodo: "ICL", porcentaje: "10" });
    expect(pedido.incrementMethod).toBe("INDEX");
    expect(pedido.incrementIndexName).toBe("ICL");
    expect(pedido).not.toHaveProperty("incrementValue");
  });
});

describe("resumenDeCondiciones", () => {
  it("muestra los centavos del alquiler y no los inventa", () => {
    expect(resumenDeCondiciones({ ...validas, alquiler: "700000.5" })[0]).toBe("Alquiler de $ 700.000,5 por mes");
    expect(resumenDeCondiciones(validas, "USD")[0]).toBe("Alquiler de US$ 700.000 por mes");
  });

  it("dice cada condición en una línea", () => {
    const lineas = resumenDeCondiciones(validas);
    expect(lineas[1]).toBe("Vence el día 5");
    expect(lineas[2]).toBe("Sube 10 % cada 6 meses");
  });
});

describe("cambio de condiciones · sin ajuste (ALQ-188)", () => {
  const meses = mesesElegibles(contrato(), "2026-09-28");

  it("un contrato sin ajuste arranca en «Sin ajuste» y con una frecuencia por si se cambia a uno que ajusta", () => {
    const c = condicionesIniciales(contrato({ incrementMethod: "NONE", incrementValue: undefined, incrementFrequencyMonths: undefined }), meses);
    expect(c.metodo).toBe("NONE");
    expect(c.frecuencia).toBe(6);
  });

  it("pasar a sin ajuste manda el pedido sin frecuencia, índice ni valor, y no valida la frecuencia", () => {
    const c: CondicionesNuevas = { ...condicionesIniciales(contrato(), meses), metodo: "NONE", frecuencia: 0 };
    expect(validarCondiciones(c, meses)).toEqual({});
    const pedido = armarPedido(c);
    expect(pedido.incrementMethod).toBe("NONE");
    expect(pedido).not.toHaveProperty("incrementFrequencyMonths");
    expect(pedido).not.toHaveProperty("incrementIndexName");
    expect(pedido).not.toHaveProperty("incrementValue");
    expect(resumenDeCondiciones(c)).toContain("Sin ajuste: el monto queda fijo");
  });
});
