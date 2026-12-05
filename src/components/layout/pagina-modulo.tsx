import { notFound } from "next/navigation";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { MODULOS } from "./modulos";

/** Página de um módulo que ainda não foi construído: estado vazio honesto, sem dados de exemplo. */
export function PaginaModuloFuturo({ href }: { href: string }) {
  const modulo = MODULOS.find((m) => m.href === href);
  if (!modulo) notFound();
  return (
    <>
      <CabecalhoPagina titulo={modulo.nome} descricao={modulo.descricao} />
      <EstadoVazio
        icone={modulo.icone}
        selo={`Disponível na Fase ${modulo.fase}`}
        titulo="Este módulo ainda não está pronto"
        texto="Nada aqui é demonstração: quando ele chegar, vai trabalhar só com os seus dados. Ele vai permitir:"
        itens={modulo.recursos}
      />
    </>
  );
}
