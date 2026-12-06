import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir } from "@/lib/dados/consultas";
import { listarPedidos } from "@/lib/dados/pedidos";
import { resumirPorCliente } from "@/lib/pdv/pedidos";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelClientes, type ClienteDaLista } from "./painel";

export const metadata: Metadata = { title: "Clientes" };

export default async function PaginaClientes({ searchParams }: { searchParams: Promise<{ nova?: string }> }) {
  const abrirNova = (await searchParams).nova === "1";
  const { supabase } = await obterSessao();
  let lista: ClienteDaLista[];
  try {
    const [clientes, pedidos] = await Promise.all([
      supabase.from("clientes").select("*").order("nome").then((r) => exigir(r, "clientes")),
      listarPedidos(supabase),
    ]);
    const resumo = resumirPorCliente(pedidos);
    lista = clientes.map((c) => ({ ...c, resumo: resumo.get(c.id) ?? null }));
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Clientes" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return (
    <>
      <CabecalhoPagina titulo="Clientes" descricao="Quem compra na loja, com total gasto, ticket médio e última compra." />
      <PainelClientes clientes={lista} abrirNova={abrirNova} />
    </>
  );
}
