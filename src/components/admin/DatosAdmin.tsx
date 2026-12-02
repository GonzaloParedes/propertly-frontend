import SectionCard from "@/components/ui/SectionCard";

/** Una cifra con su rótulo. `nota` aclara qué cuenta (p. ej. «Planes Pro + Ultra»). */
export function Dato({ etiqueta, valor, nota }: Readonly<{ etiqueta: string; valor: string; nota?: string }>) {
  return (
    <div className="min-w-0 rounded-[14px] p-3" style={{ background: "var(--bg)" }}>
      <dt className="text-[15px] break-words" style={{ color: "var(--text-2)" }}>{etiqueta}</dt>
      <dd className="mt-1 font-heading text-[22px] leading-tight font-bold break-words">{valor}</dd>
      {nota && <p className="mt-1 text-[14px] break-words" style={{ color: "var(--text-2)" }}>{nota}</p>}
    </div>
  );
}

/** Rejilla de `Dato`: dos columnas en celular (375 px), tres desde `sm`. */
export function Datos({ children }: Readonly<{ children: React.ReactNode }>) {
  return <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">{children}</dl>;
}

export function Subtitulo({ children }: Readonly<{ children: React.ReactNode }>) {
  return <h3 className="font-heading text-[17px] font-bold">{children}</h3>;
}

export function SeccionAdmin(props: Readonly<{ id: string; title: string; description?: string; icon: React.ReactNode; children: React.ReactNode }>) {
  return <SectionCard {...props} />;
}
