import type { ReactNode } from "react";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import type { CelulaCsv } from "@/lib/relatorios/csv";
import { BaixarCsv } from "./baixar-csv";

export interface ColunaRelatorio<T> {
  titulo: string;
  /** Cabeçalho no CSV (padrão: o título). Use para indicar unidade, ex.: "Faturamento (R$)". */
  tituloCsv?: string;
  direita?: boolean;
  tela: (l: T) => ReactNode;
  csv: (l: T) => CelulaCsv;
  /** Valor da linha de total (tela e CSV); sem isso a célula do total fica vazia. */
  total?: { tela: ReactNode; csv: CelulaCsv };
  classe?: string;
}

/** Tabela de relatório e o mesmo conteúdo em CSV (as duas saem das mesmas colunas). */
export function TabelaRelatorio<T>({ linhas, colunas, chave, nomeArquivo, vazio = "Nenhum dado no período.", acoes }: { linhas: readonly T[]; colunas: ColunaRelatorio<T>[]; chave: (l: T) => string; nomeArquivo: string; vazio?: string; acoes?: ReactNode }) {
  const temTotal = colunas.some((c) => c.total);
  const csv: CelulaCsv[][] = [colunas.map((c) => c.tituloCsv ?? c.titulo), ...linhas.map((l) => colunas.map((c) => c.csv(l)))];
  if (temTotal) csv.push(colunas.map((c, k) => (c.total ? c.total.csv : k === 0 ? "Total" : null)));
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
        <p className="text-xs text-texto-suave">{linhas.length} linha(s)</p>
        <div className="flex flex-wrap gap-2">
          {acoes}
          <BaixarCsv nome={nomeArquivo} linhas={csv} />
        </div>
      </div>
      {linhas.length === 0 ? (
        <p className="px-5 pb-6 text-sm text-texto-suave">{vazio}</p>
      ) : (
        <Tabela>
          <thead>
            <tr>
              {colunas.map((c) => (
                <Th key={c.titulo} alinhar={c.direita ? "direita" : "esquerda"}>
                  {c.titulo}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={chave(l)} className="hover:bg-calculado/50">
                {colunas.map((c) => (
                  <Td key={c.titulo} alinhar={c.direita ? "direita" : "esquerda"} className={`${c.direita ? "numeros whitespace-nowrap" : ""} ${c.classe ?? ""}`}>
                    {c.tela(l)}
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
          {temTotal && (
            <tfoot>
              <tr className="font-semibold">
                {colunas.map((c, k) => (
                  <Td key={c.titulo} alinhar={c.direita ? "direita" : "esquerda"} className={`bg-creme/50 ${c.direita ? "numeros whitespace-nowrap" : ""}`}>
                    {c.total ? c.total.tela : k === 0 ? "Total" : null}
                  </Td>
                ))}
              </tr>
            </tfoot>
          )}
        </Tabela>
      )}
    </div>
  );
}
