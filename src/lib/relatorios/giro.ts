/**
 * Giro de estoque, cobertura e peças paradas, por produto (aba Giro Estoque da planilha).
 *
 *   estoque final   = saldo de hoje (só variantes com saldo positivo)
 *   estoque inicial = saldo de hoje − movimentos desde o início do período (nunca abaixo de 0)
 *   estoque médio   = (inicial + final) ÷ 2
 *   giro (vezes)    = peças vendidas no período ÷ estoque médio
 *   cobertura (dias)= estoque final ÷ (peças vendidas ÷ dias do período)
 *   dias parado     = hoje − última venda (ou, sem venda, o primeiro movimento de estoque)
 *   parada          = tem estoque e está há `diasParada` dias ou mais sem vender
 */
import { diferencaDias } from "@/lib/tarefas/datas";

export interface ProdutoGiroEntrada {
  id: string;
  sku: string;
  nome: string;
  categoria: string | null;
  ativo: boolean;
  custoCentavos: number | null;
  precoCentavos: number | null;
  /** Saldo de hoje (soma das variantes com saldo positivo). */
  saldo: number;
}

export interface MovimentoGiro {
  produto_id: string;
  quantidade: number;
  /** "AAAA-MM-DD" (São Paulo). */
  dia: string;
}

export interface VendaGiro {
  pecas: number;
  /** Último dia de venda concluída (qualquer época). */
  ultimaVenda: string | null;
}

export interface LinhaGiro extends ProdutoGiroEntrada {
  vendidas: number;
  estoqueInicial: number;
  estoqueMedio: number;
  giro: number | null;
  coberturaDias: number | null;
  diasParado: number | null;
  parada: boolean;
  valorParadoCentavos: number;
}

export const DIAS_PARADA_PADRAO = 60;

export function analisarGiro(entrada: {
  produtos: readonly ProdutoGiroEntrada[];
  /** Todos os movimentos (para o primeiro movimento de cada produto e o saldo do início do período). */
  movimentos: readonly MovimentoGiro[];
  /** Vendas do período por produto, com a última venda de todos os tempos. */
  vendas: ReadonlyMap<string, VendaGiro>;
  de: string;
  hoje: string;
  diasParada?: number;
}): LinhaGiro[] {
  const { produtos, movimentos, vendas, de, hoje } = entrada;
  const limite = entrada.diasParada ?? DIAS_PARADA_PADRAO;
  const diasPeriodo = diferencaDias(de, hoje) + 1;
  const desde = new Map<string, number>();
  const primeiro = new Map<string, string>();
  for (const m of movimentos) {
    if (m.dia >= de && m.dia <= hoje) desde.set(m.produto_id, (desde.get(m.produto_id) ?? 0) + m.quantidade);
    const p = primeiro.get(m.produto_id);
    if (!p || m.dia < p) primeiro.set(m.produto_id, m.dia);
  }
  return produtos.map((p) => {
    const v = vendas.get(p.id);
    const vendidas = v?.pecas ?? 0;
    const estoqueInicial = Math.max(0, p.saldo - (desde.get(p.id) ?? 0));
    const estoqueMedio = (estoqueInicial + p.saldo) / 2;
    const referencia = v?.ultimaVenda ?? primeiro.get(p.id) ?? null;
    const diasParado = referencia ? Math.max(0, diferencaDias(referencia, hoje)) : null;
    const parada = p.saldo > 0 && diasParado !== null && diasParado >= limite;
    return {
      ...p,
      vendidas,
      estoqueInicial,
      estoqueMedio,
      giro: estoqueMedio > 0 ? vendidas / estoqueMedio : null,
      coberturaDias: vendidas > 0 ? p.saldo / (vendidas / diasPeriodo) : null,
      diasParado,
      parada,
      valorParadoCentavos: parada ? (p.custoCentavos ?? 0) * p.saldo : 0,
    };
  });
}
