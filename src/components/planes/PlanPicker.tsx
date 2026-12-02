"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import {
  nombreDelPlanPublico,
  planPublico,
  recomendarPlan,
  type CodigoDePlanPublico,
  type PeriodoDeCobro,
  type PlanPublico,
} from "@/lib/suscripcion";
import "./plan-picker.css";

const pesos = (monto: number) => `$${monto.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;

/** Lo que hace el botón de una tarjeta: ir a un enlace o llamar a algo. Cambia según dónde se muestra el selector. */
export type AccionDeTarjeta =
  | { tipo: "enlace"; texto: string; href: string; secundario?: boolean; nota?: string }
  | { tipo: "boton"; texto: string; alHacerClic?: () => void; secundario?: boolean; deshabilitado?: boolean; ocupado?: boolean; nota?: string };

const TODOS_INCLUYEN = [
  "Propiedades e inquilinos ilimitados",
  "Contratos, cuotas y cobranzas",
  "Portal y recordatorios por correo para el inquilino",
  "Ajustes por ICL o IPC",
  "Carga de contratos desde PDF",
  "Herramientas: aumentos, BCRA y estimación de alquiler",
] as const;

const MAXIMO_DEL_RECOMENDADOR = 40;

/** La acción de cada tarjeta en la landing: crear cuenta en Basic, probar 30 días en Pro y Ultra. */
function accionDeLaLanding(plan: PlanPublico): AccionDeTarjeta {
  if (plan.code === "BASIC") return { tipo: "enlace", texto: "Crear cuenta gratis", href: "/registro", secundario: true };
  return { tipo: "enlace", texto: "Probar 30 días gratis", href: "/registro", secundario: plan.code !== "PRO", nota: "El primer cobro es cuando termina la prueba." };
}

function Item({ texto, incluido = true }: Readonly<{ texto: string; incluido?: boolean }>) {
  return <li className={incluido ? undefined : "pp-no"}>
    {incluido ? <Icon name="check" size={16} /> : <Icon name="minus" size={16} />}{texto}
  </li>;
}

function Tarjeta({ plan, periodo, actual, recomendado, accion, enLaApp }: Readonly<{
  plan: PlanPublico;
  periodo: PeriodoDeCobro;
  actual: boolean;
  recomendado: boolean;
  accion: AccionDeTarjeta;
  enLaApp: boolean;
}>) {
  const idNombre = useId();
  const anual = periodo === "YEARLY";
  const precio = anual ? plan.yearly : plan.monthly;
  const gratis = plan.monthly.baseAmount === 0;
  const destacado = plan.code === "PRO";
  const sinTope = plan.maxContracts === null;
  const unidad = gratis ? "para siempre" : anual ? "por año" : "por mes";
  let equivale = "";
  if (!gratis) equivale = anual ? `Equivale a ${pesos(Math.round(plan.yearly.baseAmount / 12 / 500) * 500)} por mes.` : `O ${pesos(plan.yearly.baseAmount)} por año, con 2 meses gratis.`;

  let cupo = `Hasta ${plan.includedContracts} alquileres activos`;
  let detalleCupo = "Precio fijo, sin cargos por alquiler.";
  if (gratis) detalleCupo = "Sin tarjeta.";
  if (sinTope) {
    cupo = `${plan.includedContracts} alquileres activos incluidos`;
    detalleCupo = `Después, ${pesos(precio.extraContractAmount)} ${anual ? "por año" : "por mes"} por cada alquiler activo de más.`;
  }
  const para = { BASIC: "Para quien alquila una o dos propiedades. Gratis.", PRO: "Para quien administra sus propias propiedades.", ULTRA: "Para carteras grandes que siguen creciendo." }[plan.code];

  let chip: React.ReactNode = null;
  if (actual) chip = <span className="pp-chip pp-chip--exito"><Icon name="check" size={14} />Su plan</span>;
  else if (recomendado) chip = <span className="pp-chip">Le conviene</span>;
  else if (destacado && !enLaApp) chip = <span className="pp-chip">El más elegido</span>;

  const clases = `pp-boton${accion.secundario ? " pp-boton--sec" : ""}`;
  return <article className="pp-plan" aria-labelledby={idNombre} data-destacado={destacado || undefined} data-recomendado={recomendado || undefined}>
    <div className="pp-plan__tope"><h3 id={idNombre} className="pp-plan__nombre">{nombreDelPlanPublico(plan.code)}</h3>{chip}</div>
    <p className="pp-plan__para">{para}</p>
    <p className="pp-plan__precio"><b>{pesos(precio.baseAmount)}</b><span>{unidad}</span></p>
    <p className="pp-plan__equivale">{equivale}</p>
    <div className="pp-cupo"><b>{cupo}</b><small>{detalleCupo}</small></div>
    <ul className="pp-plan__items">
      <Item texto="Todas las funciones" />
      {gratis ? <Item texto="Recibos con la marca Alquia" incluido={false} /> : <Item texto="Recibos sin marca" />}
      {sinTope && <Item texto="Sin tope de alquileres" />}
    </ul>
    <div className="pp-plan__accion">
      {accion.tipo === "enlace"
        ? <Link href={accion.href} className={clases}>{accion.texto}</Link>
        : <button type="button" className={clases} onClick={accion.alHacerClic} disabled={accion.deshabilitado || accion.ocupado} aria-busy={accion.ocupado || undefined}>{accion.texto}</button>}
      <p className="pp-plan__nota">{accion.nota}</p>
    </div>
  </article>;
}

/**
 * El selector de planes que comparten la landing y «Cambiar de plan» en la app (ALQ-245): una tarjeta por plan,
 * el interruptor mensual/anual, el recomendador por alquileres activos y lo que incluyen todos los planes.
 * Cambia sólo lo que le pasa quien lo usa: `actual` marca «Su plan», `accionDe` decide el botón de cada tarjeta
 * (sin él, los de la landing), `activosIniciales` es dónde arranca el recomendador y `aviso` un texto sobre las tarjetas.
 */
export default function PlanPicker({ planes, actual, activosIniciales = 7, accionDe, aviso, periodoInicial = "MONTHLY", alCambiarPeriodo }: Readonly<{
  planes: readonly PlanPublico[];
  actual?: CodigoDePlanPublico;
  activosIniciales?: number;
  accionDe?: (plan: PlanPublico, periodo: PeriodoDeCobro) => AccionDeTarjeta;
  aviso?: React.ReactNode;
  periodoInicial?: PeriodoDeCobro;
  alCambiarPeriodo?: (periodo: PeriodoDeCobro) => void;
}>) {
  const [periodo, setPeriodo] = useState<PeriodoDeCobro>(periodoInicial);
  const [activos, setActivos] = useState(Math.min(Math.max(activosIniciales, 1), MAXIMO_DEL_RECOMENDADOR));
  const idCantidad = useId();
  const anual = periodo === "YEARLY";
  const recomendacion = recomendarPlan(planes, activos, periodo);
  const elegir = (nuevo: PeriodoDeCobro) => { setPeriodo(nuevo); alCambiarPeriodo?.(nuevo); };

  let precioRecomendado = "$0";
  if (recomendacion.costo > 0) precioRecomendado = `${pesos(recomendacion.costo)} ${anual ? "por año" : "por mes"}`;
  const { plan: sugerido, demas } = recomendacion;
  let detalle = `Hasta ${sugerido.includedContracts} alquileres activos, precio fijo.`;
  if (sugerido.code === "BASIC") detalle = `Hasta ${sugerido.includedContracts} alquileres activos, sin costo.`;
  else if (sugerido.maxContracts === null) {
    const extra = (anual ? sugerido.yearly : sugerido.monthly).extraContractAmount;
    detalle = demas > 0 ? `${sugerido.includedContracts} incluidos + ${demas} de más a ${pesos(extra)} cada uno.` : `Hasta ${sugerido.includedContracts} alquileres activos incluidos.`;
  }

  return <div className="pp">
    <div className="pp-cabeza">
      <div className="pp-periodo" role="group" aria-label="Forma de pago">
        <button type="button" aria-pressed={!anual} onClick={() => elegir("MONTHLY")}>Mensual</button>
        <button type="button" aria-pressed={anual} onClick={() => elegir("YEARLY")}>Anual <em>· 2 meses gratis</em></button>
      </div>
    </div>
    {aviso && <p className="pp-aviso"><Icon name="clock" size={18} />{aviso}</p>}

    <div className="pp-planes">
      {(["BASIC", "PRO", "ULTRA"] as const).map((codigo) => {
        const plan = planPublico(planes, codigo);
        return <Tarjeta key={codigo} plan={plan} periodo={periodo} actual={actual === codigo} recomendado={recomendacion.plan.code === codigo}
          accion={(accionDe ?? accionDeLaLanding)(plan, periodo)} enLaApp={accionDe !== undefined} />;
      })}
    </div>

    <div className="pp-recomienda">
      <div>
        <label htmlFor={idCantidad}>¿Cuántos alquileres activos tiene?</label>
        <div className="pp-recomienda__fila">
          <input id={idCantidad} type="range" min={1} max={MAXIMO_DEL_RECOMENDADOR} value={activos} aria-describedby={`${idCantidad}-res`} onChange={(e) => setActivos(Number(e.target.value))} />
          <output htmlFor={idCantidad}>{activos}</output>
        </div>
      </div>
      <div className="pp-recomienda__res" id={`${idCantidad}-res`} aria-live="polite">
        <small>Le conviene</small>
        <b>{nombreDelPlanPublico(sugerido.code)} · {precioRecomendado}</b>
        <p>{detalle}</p>
      </div>
    </div>

    <div className="pp-todos">
      <h3>Todos los planes incluyen</h3>
      <ul>{TODOS_INCLUYEN.map((texto) => <li key={texto}><Icon name="check" size={16} />{texto}</li>)}</ul>
    </div>

    <p className="pp-letra">Precios finales en pesos, con IVA incluido. Se ajustan cada trimestre por IPC y le avisamos 15 días antes. El pago anual congela el precio por 12 meses. Puede cancelar cuando quiera.</p>
  </div>;
}
