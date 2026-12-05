/** "Estimado" (cadastro, contorno tracejado) × "Realizado" (vendas, sólido). Ver DESIGN.md. */
export function Selo({ tipo }: { tipo: "estimado" | "realizado" }) {
  if (tipo === "estimado") {
    return (
      <span className="rounded-full border border-dashed border-caramelo px-2 py-0.5 text-[0.65rem] font-semibold text-texto-suave" title="Calculado a partir do cadastro (não de vendas)">
        Estimado
      </span>
    );
  }
  return (
    <span className="rounded-full bg-caramelo px-2 py-0.5 text-[0.65rem] font-semibold text-white" title="Calculado a partir das vendas registradas">
      Realizado
    </span>
  );
}

/** Etiqueta neutra (ex.: "Pausada", "Padrão"). */
export function Etiqueta({ children, tom = "neutro" }: { children: React.ReactNode; tom?: "neutro" | "ok" | "alerta" | "erro" }) {
  const cores = {
    neutro: "bg-creme text-texto-suave",
    ok: "bg-status-dentro/15 text-status-dentro",
    alerta: "bg-status-abaixo/15 text-status-abaixo",
    erro: "bg-status-prejuizo/15 text-status-prejuizo",
  } as const;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${cores[tom]}`}>{children}</span>;
}
