"use client";

import { CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao, BotaoLink } from "@/components/ui/botao";
import { CabecalhoCartao, Cartao } from "@/components/ui/cartao";
import { useNotificar } from "@/components/ui/notificacoes";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import { formatarMoeda, formatarNumero, formatarPercentual } from "@/lib/formatos";
import { lerPrecificacao, type ResultadoLeitura } from "@/lib/planilha/importar";
import { importarPlanilha, type ResumoImportacao } from "./acoes";

const LIMITE_BYTES = 10 * 1024 * 1024;

export function Importador({ skusExistentes }: { skusExistentes: string[] }) {
  const notificar = useNotificar();
  const [importando, iniciar] = useTransition();
  const [lendo, setLendo] = useState(false);
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [aba, setAba] = useState<string | null>(null);
  const [leitura, setLeitura] = useState<ResultadoLeitura | null>(null);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const [modo, setModo] = useState<"pular" | "atualizar">("pular");
  const [resumo, setResumo] = useState<ResumoImportacao | null>(null);

  const existentes = new Set(skusExistentes);
  const novos = leitura?.produtos.filter((p) => !existentes.has(p.sku)) ?? [];
  const repetidos = leitura?.produtos.filter((p) => existentes.has(p.sku)) ?? [];

  const ler = async (f: File | undefined) => {
    if (!f) return;
    setErroArquivo(null);
    setLeitura(null);
    setResumo(null);
    if (f.size > LIMITE_BYTES) return setErroArquivo("Arquivo maior que 10 MB.");
    setLendo(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
      const nome = wb.SheetNames.find((n) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes("precificacao")) ?? wb.SheetNames[0];
      if (!nome) throw new Error("A planilha não tem abas.");
      const linhas = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nome]!, { header: 1, raw: true, defval: null, blankrows: true });
      setArquivo(f.name);
      setAba(nome);
      setLeitura(lerPrecificacao(linhas));
    } catch (e) {
      setErroArquivo(`Não foi possível ler o arquivo: ${e instanceof Error ? e.message : "formato desconhecido"}. Use .xlsx, .xls ou .csv.`);
    } finally {
      setLendo(false);
    }
  };

  const importar = () => {
    if (!leitura || leitura.produtos.length === 0) return;
    const total = modo === "pular" ? novos.length : leitura.produtos.length;
    if (total === 0) return notificar({ tipo: "erro", texto: "Todos os códigos já existem. Escolha “Atualizar” para sobrescrever." });
    const texto = modo === "pular" ? `Cadastrar ${novos.length} produtos novos?` : `Cadastrar ${novos.length} e atualizar ${repetidos.length} produtos existentes (custo, preço e margem)?`;
    if (!window.confirm(`${texto} Tudo é gravado de uma vez: se algo falhar, nada é importado.`)) return;
    iniciar(async () => {
      const r = await importarPlanilha({ modo_conflito: modo, produtos: leitura.produtos.map((p) => ({ sku: p.sku, nome: p.nome, categoria: p.categoria, fornecedor: p.fornecedor, custo_aquisicao_centavos: p.custo_aquisicao_centavos, frete_rateado_centavos: p.frete_rateado_centavos, outros_custos_centavos: p.outros_custos_centavos, margem_desejada: p.margem_desejada, preco_praticado_centavos: p.preco_praticado_centavos })) });
      if (!r.ok) return notificar({ tipo: "erro", texto: r.erro });
      setResumo(r.dados ?? null);
      notificar({ tipo: "sucesso", texto: r.mensagem ?? "Importado." });
    });
  };

  if (resumo)
    return (
      <Cartao className="p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-1 text-status-dentro" size={22} aria-hidden />
          <div>
            <h2 className="font-serif text-2xl font-semibold text-marrom">Importação concluída</h2>
            <ul className="mt-2 space-y-1 text-sm">
              <li>{resumo.produtos_criados} produtos cadastrados</li>
              {resumo.produtos_atualizados > 0 && <li>{resumo.produtos_atualizados} produtos atualizados (o histórico guardou os valores anteriores)</li>}
              {resumo.produtos_pulados > 0 && <li>{resumo.produtos_pulados} já existiam e foram mantidos como estavam</li>}
              {resumo.categorias_criadas > 0 && <li>{resumo.categorias_criadas} categorias criadas</li>}
              {resumo.fornecedores_criados > 0 && <li>{resumo.fornecedores_criados} fornecedores criados</li>}
            </ul>
            <p className="mt-3 text-sm text-texto-suave">Cada produto novo ganhou uma variante com o mesmo código. Adicione tamanhos e cores no cadastro de cada peça.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <BotaoLink href="/produtos">Ver produtos</BotaoLink>
              <Botao variante="secundario" onClick={() => setResumo(null)}>
                Importar outro arquivo
              </Botao>
            </div>
          </div>
        </div>
      </Cartao>
    );

  return (
    <div className="flex flex-col gap-5">
      <Cartao>
        <CabecalhoCartao titulo="1. Escolha o arquivo" descricao="A leitura acontece no seu navegador. Nada é gravado até você confirmar." />
        <div className="p-5">
          <label htmlFor="arquivo" className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-linha bg-creme/40 px-4 py-8 text-center hover:border-caramelo">
            <FileSpreadsheet size={28} strokeWidth={1.5} className="text-texto-suave" aria-hidden />
            <span className="font-semibold">{lendo ? "Lendo…" : arquivo ? `${arquivo} · aba “${aba}”` : "Clique para escolher a planilha"}</span>
            <span className="text-xs text-texto-suave">.xlsx, .xls ou .csv · usa a aba “Precificação” (ou a primeira aba)</span>
          </label>
          <input id="arquivo" type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => ler(e.target.files?.[0])} />
          {erroArquivo && (
            <div className="mt-3">
              <Aviso tipo="erro">{erroArquivo}</Aviso>
            </div>
          )}
        </div>
      </Cartao>

      {leitura && (
        <>
          <Cartao>
            <CabecalhoCartao titulo="2. Confira" descricao={`${leitura.produtos.length} prontos · ${leitura.erros.length} com problema · ${novos.length} novos · ${repetidos.length} já cadastrados`} />
            <div className="flex flex-col gap-3 p-5">
              {leitura.avisos.map((a) => (
                <Aviso key={a} tipo="info">
                  {a}
                </Aviso>
              ))}
              {(leitura.custosFixos.valorMensalCentavos || leitura.custosFixos.pecasPrevistas) && (
                <Aviso tipo="info">
                  A planilha tem custos fixos de {formatarMoeda(leitura.custosFixos.valorMensalCentavos)} por mês e {formatarNumero(leitura.custosFixos.pecasPrevistas)} peças previstas. Esses valores não são importados: cadastre as
                  despesas em{" "}
                  <Link href="/despesas" className="font-semibold underline">
                    Despesas
                  </Link>{" "}
                  e escolha o método “valor por peça” em Configurações, se preferir o cálculo da planilha.
                </Aviso>
              )}
              {leitura.erros.length > 0 && (
                <details className="rounded-xl border border-status-prejuizo/40 p-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-status-prejuizo">
                    {leitura.erros.length} {leitura.erros.length === 1 ? "linha não será importada" : "linhas não serão importadas"}
                  </summary>
                  <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                    {leitura.erros.map((e) => (
                      <li key={e.linha}>
                        Linha {e.linha}
                        {e.sku ? ` (${e.sku})` : ""}: {e.mensagem}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            {leitura.produtos.length > 0 && (
              <div className="max-h-[28rem] overflow-auto border-t border-linha">
                <Tabela>
                  <thead>
                    <tr>
                      <Th>Linha</Th>
                      <Th>Código</Th>
                      <Th>Produto</Th>
                      <Th>Categoria</Th>
                      <Th>Fornecedor</Th>
                      <Th alinhar="direita">Custo</Th>
                      <Th alinhar="direita">Frete + outros</Th>
                      <Th alinhar="direita">Margem</Th>
                      <Th alinhar="direita">Preço</Th>
                      <Th>Situação</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {leitura.produtos.map((p) => {
                      const existe = existentes.has(p.sku);
                      return (
                        <tr key={p.linha}>
                          <Td className="text-texto-suave">{p.linha}</Td>
                          <Td className="whitespace-nowrap font-semibold">{p.sku}</Td>
                          <Td>{p.nome}</Td>
                          <Td>{p.categoria ?? "—"}</Td>
                          <Td>{p.fornecedor ?? "—"}</Td>
                          <Td alinhar="direita">{formatarMoeda(p.custo_aquisicao_centavos)}</Td>
                          <Td alinhar="direita">{formatarMoeda(p.frete_rateado_centavos + p.outros_custos_centavos)}</Td>
                          <Td alinhar="direita">{p.margem_desejada === null ? "padrão" : formatarPercentual(p.margem_desejada, 1)}</Td>
                          <Td alinhar="direita">{formatarMoeda(p.preco_praticado_centavos)}</Td>
                          <Td className="whitespace-nowrap text-xs">{existe ? (modo === "pular" ? "Já existe: mantém" : "Já existe: atualiza") : "Novo"}</Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Tabela>
              </div>
            )}
          </Cartao>

          {leitura.produtos.length > 0 && (
            <Cartao>
              <CabecalhoCartao titulo="3. Importe" />
              <div className="flex flex-col gap-4 p-5">
                {repetidos.length > 0 && (
                  <fieldset className="flex flex-col gap-2 text-sm">
                    <legend className="mb-1 font-semibold">{repetidos.length} códigos já existem no sistema. O que fazer com eles?</legend>
                    <label className="flex items-center gap-2">
                      <input type="radio" name="modo" checked={modo === "pular"} onChange={() => setModo("pular")} className="accent-marrom" /> Manter como estão (importa só os novos)
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="radio" name="modo" checked={modo === "atualizar"} onChange={() => setModo("atualizar")} className="accent-marrom" /> Atualizar nome, custos, margem e preço com os da planilha
                    </label>
                  </fieldset>
                )}
                <div>
                  <Botao onClick={importar} carregando={importando}>
                    <Upload size={16} aria-hidden /> Importar {modo === "pular" ? novos.length : leitura.produtos.length} produtos
                  </Botao>
                </div>
              </div>
            </Cartao>
          )}
        </>
      )}
    </div>
  );
}
