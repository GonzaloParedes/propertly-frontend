import { describe, expect, it } from "vitest";
import { consecuenciaDe, faltaResponder, mesesTranscurridos, mesesElegibles, NINGUNO, paidThroughDe, periodosDelBackend, vencimientoDe } from "@/lib/transcurridos";

const base = { inicioISO: "2026-06-01", plazoMeses: 36, diaVencimiento: 10, hoyISO: "2026-10-10" };

describe("mesesTranscurridos", () => {
  it("de junio a octubre con vencimiento el 10: el 10/10 todavía no pasó", () => {
    expect(mesesTranscurridos(base)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09"]);
  });

  it("un día después, octubre también cuenta", () => {
    expect(mesesTranscurridos({ ...base, hoyISO: "2026-10-11" })).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]);
  });

  it("la primera cuota nunca vence antes del inicio: empezar hoy con vencimiento el 1 no es histórico", () => {
    expect(mesesTranscurridos({ inicioISO: "2026-12-04", plazoMeses: 12, diaVencimiento: 1, hoyISO: "2026-12-04" })).toEqual([]);
    expect(mesesTranscurridos({ inicioISO: "2026-12-04", plazoMeses: 12, diaVencimiento: 4, hoyISO: "2026-12-04" })).toEqual([]);
    expect(mesesTranscurridos({ inicioISO: "2026-12-04", plazoMeses: 12, diaVencimiento: 1, hoyISO: "2026-12-05" })).toEqual(["2026-12"]);
  });

  it("un contrato que arranca este mes con el vencimiento por delante no pregunta nada", () => {
    expect(mesesTranscurridos({ ...base, inicioISO: "2026-10-01" })).toEqual([]);
    expect(mesesTranscurridos({ ...base, inicioISO: "2026-12-01" })).toEqual([]);
  });

  it("arrancar a mitad de mes cuenta ese mes si su vencimiento ya pasó", () => {
    expect(mesesTranscurridos({ ...base, inicioISO: "2026-09-15" })).toEqual(["2026-09"]);
  });

  it("cruza años: un contrato de marzo de 2025 tiene 19 cuotas transcurridas en octubre de 2026", () => {
    const meses = mesesTranscurridos({ ...base, inicioISO: "2025-03-01" });
    expect(meses).toHaveLength(19);
    expect(meses[0]).toBe("2025-03");
    expect(meses[18]).toBe("2026-09");
  });

  it("no pasa del fin del contrato", () => {
    expect(mesesTranscurridos({ ...base, inicioISO: "2026-06-01", plazoMeses: 2 })).toEqual(["2026-06", "2026-07"]);
  });

  it("con fechas incompletas no hay nada que decidir", () => {
    expect(mesesTranscurridos({ ...base, inicioISO: "" })).toEqual([]);
    expect(mesesTranscurridos({ ...base, plazoMeses: 0 })).toEqual([]);
  });
});

describe("vencimientoDe", () => {
  const args = { inicioISO: "2026-12-04" };
  it("la primera cuota vence el día de inicio si el vencimiento cae antes", () => {
    expect(vencimientoDe({ ...args, periodo: "2026-12", diaVencimiento: 1 })).toBe("2026-12-04");
  });
  it("la primera cuota vence el día del vencimiento si cae el día del inicio o después", () => {
    expect(vencimientoDe({ ...args, periodo: "2026-12", diaVencimiento: 4 })).toBe("2026-12-04");
    expect(vencimientoDe({ ...args, periodo: "2026-12", diaVencimiento: 10 })).toBe("2026-12-10");
  });
  it("las demás cuotas conservan el día del vencimiento", () => {
    expect(vencimientoDe({ ...args, periodo: "2027-01", diaVencimiento: 1 })).toBe("2027-01-01");
    expect(vencimientoDe({ inicioISO: "2026-11-20", periodo: "2026-12", diaVencimiento: 10 })).toBe("2026-12-10");
  });
});

describe("periodosDelBackend", () => {
  it("lee la lista que manda el backend en errors.elapsed", () => {
    expect(periodosDelBackend({ elapsed: "2026-06, 2026-07" })).toEqual(["2026-06", "2026-07"]);
  });

  it("ignora lo que no tiene forma de mes, y sin lista devuelve null", () => {
    expect(periodosDelBackend({ elapsed: "basura" })).toBeNull();
    expect(periodosDelBackend(null)).toBeNull();
    expect(periodosDelBackend({})).toBeNull();
  });
});

describe("la respuesta y lo que se manda", () => {
  const meses = ["2026-06", "2026-07"];

  it("sin responder, no se manda nada y falta responder", () => {
    expect(paidThroughDe("", meses)).toBeUndefined();
    expect(faltaResponder("", meses)).toBe(true);
  });

  it("«Ninguno todavía» se manda como null, no como ausente", () => {
    expect(paidThroughDe(NINGUNO, meses)).toEqual({ paidThrough: null });
    expect(faltaResponder(NINGUNO, meses)).toBe(false);
  });

  it("un mes se manda tal cual", () => {
    expect(paidThroughDe("2026-07", meses)).toEqual({ paidThrough: "2026-07" });
  });

  it("sin cuotas transcurridas no hay nada que mandar ni que responder", () => {
    expect(paidThroughDe("", [])).toBeUndefined();
    expect(faltaResponder("", [])).toBe(false);
  });
});

describe("consecuenciaDe", () => {
  const meses = ["2026-06", "2026-07", "2026-08", "2026-09"];
  const entrada = { meses, inicioISO: "2026-06-01", alquiler: 450000, frecuenciaMeses: 12, tieneRecargo: true, hoyISO: "2026-10-10" };

  it("pagado hasta agosto, con punitorios: cobradas, deuda con total y la fecha en que corre el recargo", () => {
    const c = consecuenciaDe({ ...entrada, respuesta: "2026-08" });
    expect(c?.frases).toEqual([
      "Junio a agosto quedan como cobradas (sin comprobante).",
      "Septiembre queda como deuda: $ 450.000.",
      "El recargo por atraso empieza a correr el 11/10.",
    ]);
    expect(c?.totalDeuda).toBe(450000);
  });

  it("sin punitorios no habla del recargo", () => {
    const c = consecuenciaDe({ ...entrada, respuesta: "2026-08", tieneRecargo: false });
    expect(c?.frases.join(" ")).not.toMatch(/recargo/);
  });

  it("«Ninguno todavía»: todo queda como deuda", () => {
    const c = consecuenciaDe({ ...entrada, respuesta: NINGUNO });
    expect(c?.frases).toEqual([
      "Ninguna cuota queda como cobrada.",
      "Junio a septiembre quedan como deuda: $ 1.800.000.",
      "El recargo por atraso empieza a correr el 11/10.",
    ]);
  });

  it("pagado hasta el último mes: no hay deuda ni recargo", () => {
    const c = consecuenciaDe({ ...entrada, respuesta: "2026-09" });
    expect(c?.frases).toEqual(["Junio a septiembre quedan como cobradas (sin comprobante).", "No queda deuda."]);
    expect(c?.deuda).toEqual([]);
  });

  it("un solo mes cobrado va en singular", () => {
    const c = consecuenciaDe({ ...entrada, meses: ["2026-06", "2026-07"], respuesta: "2026-06" });
    expect(c?.frases[0]).toBe("Junio queda como cobrada (sin comprobante).");
  });

  it("si el mes adeudado ya es posterior al primer aumento, no se inventa un total", () => {
    // Con aumento cada 3 meses desde junio, septiembre ya paga el alquiler actualizado.
    const c = consecuenciaDe({ ...entrada, frecuenciaMeses: 3, respuesta: "2026-08" });
    expect(c?.totalDeuda).toBeNull();
    expect(c?.frases[1]).toBe("Septiembre queda como deuda.");
  });

  it("incluye el año cuando el rango no es del año en curso", () => {
    const c = consecuenciaDe({ ...entrada, meses: ["2025-11", "2025-12", "2026-01"], inicioISO: "2025-11-01", respuesta: "2026-01" });
    expect(c?.frases[0]).toBe("Noviembre 2025 a enero 2026 quedan como cobradas (sin comprobante).");
  });

  it("sin responder o sin meses transcurridos no hay consecuencia que mostrar", () => {
    expect(consecuenciaDe({ ...entrada, respuesta: "" })).toBeNull();
    expect(consecuenciaDe({ ...entrada, meses: [], respuesta: NINGUNO })).toBeNull();
  });
});


describe("consecuenciaDe · primera cuota y recargo (ALQ-263)", () => {
  const comun = { alquiler: 100000, frecuenciaMeses: 12 as number | null, hoyISO: "2026-12-04" };

  it("empieza hoy con vencimiento el 1 y «Ninguno»: «Diciembre vence hoy.», sin deuda, aviso ni recargo", () => {
    const c = consecuenciaDe({ ...comun, meses: ["2026-12"], inicioISO: "2026-12-04", diaVencimiento: 1, tieneRecargo: true, diasDeGracia: 5, respuesta: NINGUNO });
    expect(c?.frases).toEqual(["Ninguna cuota queda como cobrada.", "No queda deuda.", "Diciembre vence hoy."]);
    expect(c?.deuda).toEqual([]);
    expect(c?.totalDeuda).toBeNull();
  });

  it("empieza hoy con vencimiento el 4: también «vence hoy»", () => {
    const c = consecuenciaDe({ ...comun, meses: ["2026-12"], inicioISO: "2026-12-04", diaVencimiento: 4, tieneRecargo: false, respuesta: NINGUNO });
    expect(c?.frases).toContain("Diciembre vence hoy.");
    expect(c?.deuda).toEqual([]);
  });

  it("empieza hoy con vencimiento el 10: diciembre queda impaga y aún no venció", () => {
    const c = consecuenciaDe({ ...comun, meses: ["2026-12"], inicioISO: "2026-12-04", diaVencimiento: 10, tieneRecargo: true, respuesta: NINGUNO });
    expect(c?.frases).toContain("Diciembre queda impaga y aún no venció.");
    expect(c?.frases.join(" ")).not.toMatch(/hoy|recargo/);
  });

  it("empezó el 20/11 con vencimiento el 10, recargo y 5 días de gracia: noviembre es deuda y el recargo corre el 5/12", () => {
    const c = consecuenciaDe({ ...comun, meses: ["2026-11", "2026-12"], inicioISO: "2026-11-20", diaVencimiento: 10, tieneRecargo: true, diasDeGracia: 5, respuesta: NINGUNO });
    expect(c?.deuda).toEqual(["2026-11"]);
    expect(c?.totalDeuda).toBe(100000);
    expect(c?.frases).toEqual([
      "Ninguna cuota queda como cobrada.",
      "Noviembre queda como deuda: $ 100.000.",
      "El recargo por atraso empieza a correr el 5/12.",
      "Diciembre queda impaga y aún no venció.",
    ]);
  });

  it("empezó el 1/12 con vencimiento el 1, recargo y 5 días de gracia: la gracia sigue y el recargo corre el 7/12", () => {
    const c = consecuenciaDe({ ...comun, meses: ["2026-12"], inicioISO: "2026-12-01", diaVencimiento: 1, tieneRecargo: true, diasDeGracia: 5, respuesta: NINGUNO });
    expect(c?.deuda).toEqual(["2026-12"]);
    expect(c?.frases).toContain("El recargo por atraso empieza a correr el 7/12.");
  });

  it("sin días de gracia el recargo corre al día siguiente de hoy", () => {
    const c = consecuenciaDe({ ...comun, meses: ["2026-11"], inicioISO: "2026-11-01", diaVencimiento: 1, tieneRecargo: true, respuesta: NINGUNO });
    expect(c?.frases).toContain("El recargo por atraso empieza a correr el 5/12.");
  });

  it("cruza el fin de mes y de año al decir la fecha del recargo", () => {
    const c = consecuenciaDe({ ...comun, hoyISO: "2026-12-30", meses: ["2026-12"], inicioISO: "2026-12-01", diaVencimiento: 28, tieneRecargo: true, respuesta: NINGUNO });
    expect(c?.frases).toContain("El recargo por atraso empieza a correr el 31/12.");
    const d = consecuenciaDe({ ...comun, hoyISO: "2026-12-31", meses: ["2026-12"], inicioISO: "2026-12-01", diaVencimiento: 28, tieneRecargo: true, respuesta: NINGUNO });
    expect(d?.frases).toContain("El recargo por atraso empieza a correr el 1/1.");
  });

  it("sin recargo en el contrato no se dice nada del recargo, y nunca se promete un aviso", () => {
    const c = consecuenciaDe({ ...comun, meses: ["2026-11", "2026-12"], inicioISO: "2026-11-20", diaVencimiento: 10, tieneRecargo: false, respuesta: NINGUNO });
    const texto = c?.frases.join(" ") ?? "";
    expect(texto).not.toMatch(/recargo/);
    expect(texto).not.toMatch(/aviso|va a recibir/);
  });
});

describe("meses elegibles y vencimientos", () => {
  it("incluye el mes actual aunque aún no haya vencido, y respeta el plazo", () => {
    expect(mesesElegibles({ inicioISO: "2026-08-01", plazoMeses: 12, hoyISO: "2026-11-10" })).toEqual(["2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(mesesElegibles({ inicioISO: "2026-12-01", plazoMeses: 12, hoyISO: "2026-11-10" })).toEqual([]);
  });
  it("distingue noviembre pendiente antes de vencer y deuda el día del vencimiento", () => {
    const args = { meses: ["2026-10", "2026-11"], respuesta: "2026-10", inicioISO: "2026-08-01", alquiler: 100, frecuenciaMeses: 12, tieneRecargo: false, diaVencimiento: 15 };
    expect(consecuenciaDe({ ...args, hoyISO: "2026-11-10" })?.frases.join(" ")).toContain("Noviembre queda impaga y aún no venció");
    // El día del vencimiento todavía no es deuda: «vence hoy».
    const venceHoy = consecuenciaDe({ ...args, hoyISO: "2026-11-15" });
    expect(venceHoy?.deuda).toEqual([]);
    expect(venceHoy?.frases).toContain("Noviembre vence hoy.");
    expect(consecuenciaDe({ ...args, hoyISO: "2026-11-16" })?.deuda).toEqual(["2026-11"]);
  });
  it("respeta una lista vacía explícita del servidor", () => {
    expect(periodosDelBackend({ elapsed: "" })).toEqual([]);
    expect(periodosDelBackend({ elapsed: "invalid" })).toBeNull();
  });
});

describe("consecuenciaDe · contrato sin ajuste (ALQ-188)", () => {
  it("sin frecuencia no hay aumentos: el total de la deuda siempre se puede decir", () => {
    const meses = ["2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06", "2025-07", "2025-08"];
    const c = consecuenciaDe({ meses, inicioISO: "2025-01-01", alquiler: 1000, frecuenciaMeses: null, tieneRecargo: false, hoyISO: "2025-09-20", respuesta: NINGUNO });
    expect(c?.totalDeuda).toBe(8000);
  });
});
