/**
 * Leitura da aba "Precificação" da planilha antiga (docs/PLANILHA.md). Puro: recebe as
 * linhas já extraídas do arquivo (matriz de células) e devolve o que dá para importar.
 */
import { Decimal, arredondarCentavos, dec } from "@/lib/financeiro/decimal";

export interface ProdutoImportado {
  linha: number; // número da linha no Excel
  sku: string;
  nome: string;
  categoria: string | null;
  fornecedor: string | null;
  custo_aquisicao_centavos: number | null;
  frete_rateado_centavos: number;
  outros_custos_centavos: number;
  margem_desejada: number | null;
  preco_praticado_centavos: number | null;
}

export interface ErroLinha {
  linha: number;
  sku: string | null;
  mensagem: string;
}

export interface ResultadoLeitura {
  produtos: ProdutoImportado[];
  erros: ErroLinha[];
  avisos: string[];
  /** Linha 2 da planilha: custos fixos mensais e peças previstas (método valor por peça). */
  custosFixos: { valorMensalCentavos: number | null; pecasPrevistas: number | null };
}

type Campo = "sku" | "nome" | "categoria" | "fornecedor" | "custo" | "frete" | "outros" | "margem" | "preco" | "imposto" | "cartao" | "comissao";

const normalizar = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Cabeçalhos aceitos (sem acento, minúsculos). A primeira coincidência ganha. */
const CABECALHOS: Record<Campo, string[]> = {
  sku: ["codigo", "sku", "cod"],
  nome: ["produto", "nome", "descricao"],
  categoria: ["categoria"],
  fornecedor: ["fornecedor"],
  custo: ["custo de compra", "custo compra", "custo"],
  frete: ["frete unitario", "frete"],
  outros: ["outros custos", "outros"],
  margem: ["margem minima (%)", "margem minima", "margem desejada", "margem"],
  preco: ["preco de venda praticado", "preco praticado", "preco de venda", "preco"],
  imposto: ["impostos (%)", "impostos", "imposto"],
  cartao: ["taxa de cartao (%)", "taxa de cartao"],
  comissao: ["comissao de venda (%)", "comissao"],
};

/** Colunas da planilha original, usadas se o cabeçalho não for reconhecido. */
const PADRAO: Partial<Record<Campo, number>> = { sku: 0, nome: 1, categoria: 2, fornecedor: 3, custo: 4, frete: 5, imposto: 6, outros: 7, cartao: 9, comissao: 10, margem: 12, preco: 14 };

function acharCabecalho(linhas: unknown[][]): { indice: number; colunas: Partial<Record<Campo, number>> } | null {
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    const celulas = (linhas[i] ?? []).map(normalizar);
    if (!celulas.some((c) => CABECALHOS.sku.includes(c)) || !celulas.some((c) => CABECALHOS.nome.includes(c))) continue;
    const colunas: Partial<Record<Campo, number>> = {};
    for (const campo of Object.keys(CABECALHOS) as Campo[]) {
      for (const nome of CABECALHOS[campo]) {
        const j = celulas.findIndex((c, k) => c === nome && !Object.values(colunas).includes(k));
        if (j >= 0) {
          colunas[campo] = j;
          break;
        }
      }
    }
    return { indice: i, colunas };
  }
  return null;
}

/** Número de célula: aceita número do Excel ou texto "1.234,56" / "R$ 49,90" / "30%". */
export function numeroCelula(v: unknown): Decimal | null | "invalido" {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? dec(v) : "invalido";
  let s = String(v).replace(/R\$/gi, "").replace(/%/g, "").replace(/\s/g, "");
  if (s === "") return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return "invalido";
  return dec(s);
}

/** Reais → centavos, meio para cima. */
function centavos(v: unknown, rotulo: string, erros: string[]): number | null {
  const n = numeroCelula(v);
  if (n === "invalido") {
    erros.push(`${rotulo} inválido`);
    return null;
  }
  if (n === null) return null;
  if (n.lt(0)) {
    erros.push(`${rotulo} negativo`);
    return null;
  }
  return arredondarCentavos(n.mul(100));
}

/** Percentual: 0,3 ou 30 ou "30%" → 0,3. */
function percentual(v: unknown, rotulo: string, erros: string[]): number | null {
  const n = numeroCelula(v);
  if (n === "invalido") {
    erros.push(`${rotulo} inválido`);
    return null;
  }
  if (n === null) return null;
  const temSinal = typeof v === "string" && v.includes("%");
  const d = temSinal || n.gt(1) ? n.div(100) : n;
  if (d.lt(0) || d.gte(1)) {
    erros.push(`${rotulo} precisa estar entre 0 e 99,99%`);
    return null;
  }
  return d.toDecimalPlaces(6).toNumber();
}

const texto = (v: unknown) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};

export function lerPrecificacao(linhas: unknown[][]): ResultadoLeitura {
  const avisos: string[] = [];
  const erros: ErroLinha[] = [];
  const produtos: ProdutoImportado[] = [];

  const achado = acharCabecalho(linhas);
  let inicio: number;
  let colunas: Partial<Record<Campo, number>>;
  if (achado) {
    inicio = achado.indice + 1;
    colunas = { ...PADRAO, ...achado.colunas };
    for (const campo of ["custo", "preco"] as const)
      if (achado.colunas[campo] === undefined) avisos.push(`Coluna de ${campo === "custo" ? "custo de compra" : "preço praticado"} não encontrada pelo nome: usando a posição da planilha original.`);
  } else {
    inicio = 3;
    colunas = PADRAO;
    avisos.push("Cabeçalho (Código, Produto…) não encontrado: lendo a partir da linha 4, nas colunas da planilha original.");
  }

  // Linha 2 da planilha original: E2 = valor mensal, F2 = peças previstas
  const l2 = linhas[1] ?? [];
  const errosIgnorados: string[] = [];
  const valorMensal = normalizar(linhas[1]?.[0]).includes("custos fixos") ? centavos(l2[4], "", errosIgnorados) : null;
  const pecasN = normalizar(linhas[1]?.[0]).includes("custos fixos") ? numeroCelula(l2[5]) : null;
  const pecas = pecasN instanceof Decimal && pecasN.isInteger() && pecasN.gt(0) ? pecasN.toNumber() : null;

  const cel = (linha: unknown[], campo: Campo) => (colunas[campo] === undefined ? null : linha[colunas[campo]!]);
  const skus = new Map<string, number>();
  let comTaxas = 0;
  let comImposto = 0;

  for (let i = inicio; i < linhas.length; i++) {
    const linha = linhas[i] ?? [];
    const numero = i + 1;
    const sku = texto(cel(linha, "sku"));
    const nome = texto(cel(linha, "nome"));
    if (!sku && !nome) continue; // linha vazia ou de fórmula sem dados

    const problemas: string[] = [];
    if (!sku) problemas.push("sem código (SKU)");
    if (!nome) problemas.push("sem nome");
    if (sku && sku.length > 60) problemas.push("código com mais de 60 caracteres");
    if (nome && nome.length > 120) problemas.push("nome com mais de 120 caracteres");
    const custo = centavos(cel(linha, "custo"), "custo de compra", problemas);
    const frete = centavos(cel(linha, "frete"), "frete", problemas);
    const outros = centavos(cel(linha, "outros"), "outros custos", problemas);
    const margem = percentual(cel(linha, "margem"), "margem", problemas);
    const preco = centavos(cel(linha, "preco"), "preço praticado", problemas);
    if (preco === 0) problemas.push("preço praticado zero");

    if (sku) {
      const chave = sku.toUpperCase();
      if (skus.has(chave)) problemas.push(`código repetido (já aparece na linha ${skus.get(chave)})`);
      else skus.set(chave, numero);
    }
    const imp = numeroCelula(cel(linha, "imposto"));
    if (imp instanceof Decimal && imp.gt(0)) comImposto++;
    for (const campo of ["cartao", "comissao"] as const) {
      const t = numeroCelula(cel(linha, campo));
      if (t instanceof Decimal && t.gt(0)) {
        comTaxas++;
        break;
      }
    }

    if (problemas.length > 0) {
      erros.push({ linha: numero, sku, mensagem: problemas.join("; ") });
      continue;
    }
    produtos.push({
      linha: numero,
      sku: sku!,
      nome: nome!,
      categoria: texto(cel(linha, "categoria")),
      fornecedor: texto(cel(linha, "fornecedor")),
      custo_aquisicao_centavos: custo,
      frete_rateado_centavos: frete ?? 0,
      outros_custos_centavos: outros ?? 0,
      margem_desejada: margem,
      preco_praticado_centavos: preco,
    });
  }

  if (comImposto > 0)
    avisos.push(
      `${comImposto} ${comImposto === 1 ? "linha tem" : "linhas têm"} imposto (%) sobre o custo. No sistema o imposto é um percentual sobre o preço de venda, definido uma vez em Configurações; essa coluna não é importada.`,
    );
  if (comTaxas > 0)
    avisos.push(`Taxa de cartão e comissão por produto não são importadas: no sistema elas ficam em Taxas e canais e valem para todas as peças.`);

  return { produtos, erros, avisos, custosFixos: { valorMensalCentavos: valorMensal || null, pecasPrevistas: pecas } };
}
