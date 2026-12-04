import { AYUDAS_JERGA, ayudaDeIndice } from "@/lib/ayudas-jerga";

describe("ayudaDeIndice", () => {
  it("devuelve la ayuda de ICL e IPC", () => {
    expect(ayudaDeIndice("ICL")).toBe(AYUDAS_JERGA.ICL);
    expect(ayudaDeIndice("IPC")).toBe(AYUDAS_JERGA.IPC);
  });
  it("no devuelve nada para otros valores", () => {
    expect(ayudaDeIndice(undefined)).toBeNull();
    expect(ayudaDeIndice("CER")).toBeNull();
  });
});
