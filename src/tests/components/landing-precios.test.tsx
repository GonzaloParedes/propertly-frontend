import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Landing from "@/components/landing-v2/Landing";
import Nav from "@/components/landing-v2/Nav";
import Precios from "@/components/landing-v2/Precios";
import { Pie } from "@/components/landing-v2/Cierre";
import { planesPublicos } from "@/lib/planes-publicos";
import { PLANES_DE_RESPALDO, planesORespaldo } from "@/lib/suscripcion";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});

const tarjeta = (nombre: string) => screen.getByRole("article", { name: nombre });
const conPrecioPro = (monto: number) => PLANES_DE_RESPALDO.map((p) => p.code === "PRO" ? { ...p, monthly: { baseAmount: monto, extraContractAmount: 0 } } : p);

describe("tarjetas de plan", () => {
  it("Basic: $0, hasta 2 alquileres activos y crear cuenta", () => {
    render(<Precios />);
    const basic = within(tarjeta("Basic"));
    expect(basic.getByText("$0")).toBeInTheDocument();
    expect(basic.getByText("para siempre")).toBeInTheDocument();
    expect(basic.getByText("Hasta 2 alquileres activos")).toBeInTheDocument();
    expect(basic.getByText("Recibos con la marca Alquia")).toBeInTheDocument();
    expect(basic.getByRole("link", { name: "Crear cuenta gratis" })).toHaveAttribute("href", "/registro");
  });

  it("Pro: destacado, $15.000 por mes, hasta 10, precio fijo y prueba de 30 días", () => {
    render(<Precios />);
    const pro = within(tarjeta("Pro"));
    expect(pro.getByText("$15.000")).toBeInTheDocument();
    expect(pro.getByText("por mes")).toBeInTheDocument();
    expect(pro.getByText("Hasta 10 alquileres activos")).toBeInTheDocument();
    expect(pro.getByText("Precio fijo, sin cargos por alquiler.")).toBeInTheDocument();
    expect(pro.getByText("O $150.000 por año, con 2 meses gratis.")).toBeInTheDocument();
    expect(tarjeta("Pro")).toHaveAttribute("data-destacado");
    expect(pro.getByText("Le conviene")).toBeInTheDocument();
    expect(pro.getByText("El primer cobro es cuando termina la prueba.")).toBeInTheDocument();
    expect(pro.getByRole("link", { name: "Probar 30 días gratis" })).toHaveAttribute("href", "/registro");
  });

  it("Ultra: $25.000 por mes, 20 incluidos, $5.000 por cada alquiler de más y sin tope", () => {
    render(<Precios />);
    const ultra = within(tarjeta("Ultra"));
    expect(ultra.getByText("$25.000")).toBeInTheDocument();
    expect(ultra.getByText("20 alquileres activos incluidos")).toBeInTheDocument();
    expect(ultra.getByText("Después, $5.000 por mes por cada alquiler activo de más.")).toBeInTheDocument();
    expect(ultra.getByText("Sin tope de alquileres")).toBeInTheDocument();
    expect(ultra.getByRole("link", { name: "Probar 30 días gratis" })).toHaveAttribute("href", "/registro");
  });

  it("cuando el recomendador marca otro plan, Pro conserva «El más elegido»", () => {
    render(<Precios />);
    fireEvent.change(screen.getByLabelText("¿Cuántos alquileres activos tiene?"), { target: { value: "2" } });
    expect(within(tarjeta("Pro")).getByText("El más elegido")).toBeInTheDocument();
  });

  it("no hay Inmobiliaria, Propietario ni contratos extra para elegir", () => {
    render(<Landing />);
    expect(screen.getAllByRole("link", { name: "Probar 30 días gratis" })).toHaveLength(2);
    expect(document.body.textContent).not.toMatch(/Inmobiliaria|Propietario|Muy pronto/);
    expect(screen.queryByRole("button", { name: /extra/i })).not.toBeInTheDocument();
  });

  it("usa los precios que recibe, no los de respaldo", () => {
    render(<Precios planes={conPrecioPro(18000)} />);
    expect(within(tarjeta("Pro")).getByText("$18.000")).toBeInTheDocument();
  });
});

describe("período", () => {
  it("Anual muestra $150.000 en Pro y $250.000 por año en Ultra", async () => {
    render(<Precios />);
    expect(screen.getByRole("button", { name: "Mensual" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: /Anual/ }));
    expect(screen.getByRole("button", { name: /Anual/ })).toHaveAttribute("aria-pressed", "true");
    const pro = within(tarjeta("Pro"));
    expect(pro.getByText("$150.000")).toBeInTheDocument();
    expect(pro.getByText("por año")).toBeInTheDocument();
    expect(pro.getByText("Equivale a $12.500 por mes.")).toBeInTheDocument();
    const ultra = within(tarjeta("Ultra"));
    expect(ultra.getByText("$250.000")).toBeInTheDocument();
    expect(ultra.getByText("Después, $50.000 por año por cada alquiler activo de más.")).toBeInTheDocument();
  });
});

describe("recomendador", () => {
  const cantidad = () => screen.getByLabelText("¿Cuántos alquileres activos tiene?");
  const poner = (valor: number) => fireEvent.change(cantidad(), { target: { value: String(valor) } });
  const resultado = () => screen.getByText("Le conviene", { selector: "small" }).parentElement!;

  it("arranca en 7: Pro, $15.000 por mes, y marca la tarjeta Pro", () => {
    render(<Precios />);
    expect(within(resultado()).getByText("Pro · $15.000 por mes")).toBeInTheDocument();
    expect(within(resultado()).getByText("Hasta 10 alquileres activos, precio fijo.")).toBeInTheDocument();
    expect(tarjeta("Pro")).toHaveAttribute("data-recomendado");
  });

  it("hasta 2 es Basic", () => {
    render(<Precios />);
    poner(2);
    expect(within(resultado()).getByText("Basic · $0")).toBeInTheDocument();
    expect(within(tarjeta("Basic")).getByText("Le conviene")).toBeInTheDocument();
  });

  it("con 23 recomienda Ultra a $40.000 por mes", () => {
    render(<Precios />);
    poner(23);
    expect(within(resultado()).getByText("Ultra · $40.000 por mes")).toBeInTheDocument();
    expect(within(resultado()).getByText("20 incluidos + 3 de más a $5.000 cada uno.")).toBeInTheDocument();
    expect(within(tarjeta("Ultra")).getByText("Le conviene")).toBeInTheDocument();
  });

  it("con 15 Ultra cuesta lo del plan base", () => {
    render(<Precios />);
    poner(15);
    expect(within(resultado()).getByText("Ultra · $25.000 por mes")).toBeInTheDocument();
    expect(within(resultado()).getByText("Hasta 20 alquileres activos incluidos.")).toBeInTheDocument();
  });

  it("acompaña el período elegido", async () => {
    render(<Precios />);
    poner(23);
    await userEvent.click(screen.getByRole("button", { name: /Anual/ }));
    expect(within(resultado()).getByText("Ultra · $400.000 por año")).toBeInTheDocument();
  });

  it("va de 1 a 40", () => {
    render(<Precios />);
    expect(cantidad()).toHaveAttribute("min", "1");
    expect(cantidad()).toHaveAttribute("max", "40");
  });
});

describe("lo que incluyen todos y la letra chica", () => {
  it("lista lo que incluyen todos los planes, sin prometer lo que no hay", () => {
    render(<Precios />);
    const lista = screen.getByRole("heading", { name: "Todos los planes incluyen" }).parentElement!;
    expect(within(lista).getByText("Carga de contratos desde PDF")).toBeInTheDocument();
    expect(within(lista).getByText("Ajustes por ICL o IPC")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/whatsapp/i);
  });

  it("aclara IVA, ajuste trimestral, precio anual congelado y cancelación", () => {
    render(<Precios />);
    expect(screen.getByText(/con IVA incluido.*cada trimestre por IPC.*15 días antes.*anual congela.*cancelar cuando quiera/)).toBeInTheDocument();
  });
});

describe("precios del backend", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sin NEXT_PUBLIC_API_URL usa el respaldo sin pedir nada", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await planesPublicos()).toEqual(PLANES_DE_RESPALDO);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lee GET /plans en el servidor y lo revalida cada hora", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.alquia.example/");
    const nuevo = PLANES_DE_RESPALDO.map((p) => p.code === "PRO" ? { ...p, monthly: { baseAmount: 18000, extraContractAmount: 0 } } : p);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(nuevo), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const planes = await planesPublicos();
    expect(planes.find((p) => p.code === "PRO")?.monthly.baseAmount).toBe(18000);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.alquia.example/plans");
    expect(fetchMock.mock.calls[0][1].next).toEqual({ revalidate: 3600 });
  });

  it.each([
    ["responde con error", () => Promise.resolve(new Response("boom", { status: 500 }))],
    ["no responde", () => Promise.reject(new Error("timeout"))],
    ["responde algo que no es la lista", () => Promise.resolve(new Response(JSON.stringify({ x: 1 }), { status: 200 }))],
  ])("si el backend %s, la sección sale con el respaldo", async (_caso, respuesta) => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.alquia.example");
    vi.stubGlobal("fetch", vi.fn(respuesta));
    const planes = await planesPublicos();
    render(<Precios planes={planes} />);
    expect(within(tarjeta("Pro")).getByText("$15.000")).toBeInTheDocument();
    expect(within(tarjeta("Ultra")).getByText("$25.000")).toBeInTheDocument();
  });

  it("un plan mal formado se reemplaza por su respaldo, plan por plan", () => {
    const planes = planesORespaldo([{ code: "PRO", includedContracts: 10 }, PLANES_DE_RESPALDO[0]]);
    expect(planes.map((p) => p.code)).toEqual(["BASIC", "PRO", "ULTRA"]);
    expect(planes[1]).toEqual(PLANES_DE_RESPALDO[1]);
  });
});

describe("en la landing", () => {
  it("la sección Precios va entre Empezar y Preguntas", () => {
    const { container } = render(<Landing />);
    const ids = Array.from(container.querySelectorAll("main > section")).map((s) => s.getAttribute("id") ?? s.className);
    const indice = ids.indexOf("precios");
    expect(ids[indice - 1]).toContain("lp-empezar");
    expect(ids[indice + 1]).toBe("preguntas");
  });

  it("el hero y el cierre dicen que es gratis hasta 2 alquileres, sin tarjeta", () => {
    render(<Landing />);
    expect(screen.getByText("Gratis hasta 2 alquileres. Sin tarjeta.")).toBeInTheDocument();
    expect(screen.getByText("Es gratis hasta 2 alquileres y no le pedimos tarjeta.")).toBeInTheDocument();
  });

  it("no usa rayas largas", () => {
    const { container } = render(<Landing />);
    expect(container.textContent).not.toMatch(/[—–]/);
  });
});

describe("preguntas frecuentes", () => {
  it("¿Cuánto cuesta? dice que Basic es gratis hasta 2, los precios de los datos y enlaza a la sección", () => {
    render(<Landing />);
    const detalle = screen.getByText("¿Cuánto cuesta?").closest("details")!;
    expect(within(detalle).getByText(/El plan Basic es gratis hasta 2 contratos activos\. Desde el tercero, Pro cuesta \$15\.000 por mes e incluye hasta 10, y Ultra cuesta \$25\.000 por mes con 20 incluidos\. Puede cargar todas las propiedades que quiera\./)).toBeInTheDocument();
    expect(within(detalle).getByRole("link", { name: "Ver los planes" })).toHaveAttribute("href", "#precios");
  });

  it("toma el precio de los planes recibidos", () => {
    render(<Landing planes={conPrecioPro(18000)} />);
    expect(screen.getByText(/Pro cuesta \$18\.000 por mes/)).toBeInTheDocument();
  });

  it.each([
    ["¿Qué pasa cuando cargo el tercer contrato?", /Pro o Ultra 30 días gratis.*primer cobro es cuando termina la prueba.*siguen funcionando igual/],
    ["¿Qué cuenta como contrato activo?", /vigente o que empieza más adelante.*terminados o vencidos no cuentan/],
    ["¿Puedo cancelar cuando quiera?", /Mantiene el plan hasta el fin del período pagado.*Basic, sin perder sus datos/],
  ])("responde «%s»", (pregunta, respuesta) => {
    render(<Landing />);
    expect(within(screen.getByText(pregunta).closest("details")!).getByText(respuesta)).toBeInTheDocument();
  });
});

describe("«Precios» en la navegación", () => {
  it("el header lleva a /#precios", () => {
    render(<Nav />);
    for (const enlace of screen.getAllByRole("link", { name: "Precios" })) expect(enlace).toHaveAttribute("href", "/#precios");
  });

  it("el menú del celular lo lleva y se cierra al tocarlo", async () => {
    render(<Nav />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir menú" }));
    const menu = within(document.getElementById("lp-menu")!);
    await userEvent.click(menu.getByRole("link", { name: "Precios" }));
    expect(document.getElementById("lp-menu")).toHaveAttribute("hidden");
  });

  it("el pie lo lleva", () => {
    render(<Pie />);
    expect(screen.getByRole("link", { name: "Precios" })).toHaveAttribute("href", "/#precios");
  });

  it("en /precios las otras anclas vuelven a la landing y «Precios» queda en la página", () => {
    render(<Nav enPrecios />);
    expect(screen.getAllByRole("link", { name: "Precios" })[0]).toHaveAttribute("href", "#precios");
    expect(screen.getAllByRole("link", { name: "Preguntas frecuentes" })[0]).toHaveAttribute("href", "/#preguntas");
  });
});

describe("/precios", () => {
  it("muestra la sección con el nav y el pie de la landing", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    const { default: Pagina, metadata } = await import("@/app/precios/page");
    render(await Pagina());
    expect(screen.getByRole("heading", { level: 2, name: "Gratis hasta 2 alquileres. Pague recién cuando crezca." })).toBeInTheDocument();
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(metadata.title).toBe("Precios | Alquia");
    vi.unstubAllEnvs();
  });
});
