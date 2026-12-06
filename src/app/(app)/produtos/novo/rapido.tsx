"use client";

import { Check, ChevronDown, Plus, Save, Wand2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { apagarFotos, EditorFotos, enviarFotos, type FotoEditor } from "@/components/produtos/fotos";
import { Aviso } from "@/components/ui/aviso";
import { BadgeStatus } from "@/components/ui/badge-status";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { AreaTexto, Campo, CampoMoeda, CampoPercentual, CLASSE_ENTRADA, Selecao, centavosParaTexto, decimalParaTextoPercentual } from "@/components/ui/campo";
import { useNotificar } from "@/components/ui/notificacoes";
import { montarContextoLoja, type ContextoLojaEntrada } from "@/lib/financeiro/contexto";
import { formatarMoeda, formatarPercentual, percentualParaDecimal, reaisParaCentavos } from "@/lib/formatos";
import { numerosProduto } from "@/lib/produtos/linhas";
import { codigoPeca, gradeVariantes } from "@/lib/produtos/sku";
import { salvarProduto } from "../acoes";

const TAMANHOS = ["PP", "P", "M", "G", "GG", "XG", "G1", "G2", "G3", "U"];

interface Props {
  uid: string;
  entradas: ContextoLojaEntrada;
  categorias: { id: string; nome: string }[];
  fornecedores: { id: string; nome: string }[];
  /** Sufixo do código gerado no servidor (o mesmo no servidor e no navegador). */
  sufixo: string;
}

/** Lista de chips editável (cores e tamanhos personalizados). */
function EntradaChips({ rotulo, valores, aoMudar, sugestoes = [], placeholder }: { rotulo: string; valores: string[]; aoMudar: (v: string[]) => void; sugestoes?: string[]; placeholder: string }) {
  const [texto, setTexto] = useState("");
  const adicionar = (t: string) => {
    const novos = t
      .split(/[,;]/)
      .map((x) => x.trim())
      .filter((x) => x && !valores.some((v) => v.toLowerCase() === x.toLowerCase()));
    if (novos.length) aoMudar([...valores, ...novos]);
    setTexto("");
  };
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold">{rotulo}</p>
      <div className="flex flex-wrap gap-2">
        {valores.map((v) => (
          <span key={v} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-marrom pl-3.5 pr-1 text-sm font-semibold text-creme">
            {v}
            <button type="button" onClick={() => aoMudar(valores.filter((x) => x !== v))} className="flex size-8 items-center justify-center rounded-full" aria-label={`Tirar ${v}`}>
              <X size={14} aria-hidden />
            </button>
          </span>
        ))}
        {sugestoes
          .filter((s) => !valores.includes(s))
          .slice(0, 6)
          .map((s) => (
            <button key={s} type="button" onClick={() => aoMudar([...valores, s])} className="inline-flex min-h-10 items-center gap-1 rounded-full border border-dashed border-linha px-3.5 text-sm text-texto-suave">
              <Plus size={13} aria-hidden /> {s}
            </button>
          ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          className={`${CLASSE_ENTRADA} h-11`}
          value={texto}
          placeholder={placeholder}
          onChange={(e) => setTexto(e.target.value)}
          enterKeyHint="done"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              adicionar(texto);
            }
          }}
          onBlur={() => texto.trim() && adicionar(texto)}
          aria-label={rotulo}
        />
        <Botao variante="secundario" className="h-11 shrink-0" onClick={() => adicionar(texto)} disabled={!texto.trim()}>
          Incluir
        </Botao>
      </div>
    </div>
  );
}

/**
 * Cadastro rápido: foto, nome, categoria, custo, preço, cores, tamanhos e quantidade, numa tela só.
 * Gera os códigos automaticamente e já lança o estoque. O resto fica em "Mais opções".
 */
export function CadastroRapido({ uid, entradas, categorias, fornecedores, sufixo }: Props) {
  const router = useRouter();
  const notificar = useNotificar();
  const [salvando, iniciar] = useTransition();
  const [fotos, setFotos] = useState<FotoEditor[]>([]);
  const [nome, setNome] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [custo, setCusto] = useState("");
  const [preco, setPreco] = useState("");
  const [cores, setCores] = useState<string[]>([]);
  const [tamanhos, setTamanhos] = useState<string[]>([]);
  const [qtd, setQtd] = useState<Record<string, string>>({});
  const [mais, setMais] = useState(false);
  const [fornecedorId, setFornecedorId] = useState("");
  const [colecao, setColecao] = useState("");
  const [frete, setFrete] = useState("");
  const [embalagem, setEmbalagem] = useState("");
  const [outros, setOutros] = useState("");
  const [margem, setMargem] = useState("");
  const [minimo, setMinimo] = useState("1");
  const [observacoes, setObservacoes] = useState("");
  const [skuManual, setSkuManual] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [progresso, setProgresso] = useState<string | null>(null);

  const ctx = useMemo(() => montarContextoLoja(entradas), [entradas]);
  const n = useMemo(
    () =>
      numerosProduto(
        {
          custoAquisicaoCentavos: custo.trim() === "" ? null : reaisParaCentavos(custo),
          freteRateadoCentavos: reaisParaCentavos(frete) ?? 0,
          embalagemCentavos: reaisParaCentavos(embalagem) ?? 0,
          outrosCustosCentavos: reaisParaCentavos(outros) ?? 0,
          margemDesejada: margem.trim() === "" ? null : percentualParaDecimal(margem),
          precoPraticadoCentavos: preco.trim() === "" ? null : reaisParaCentavos(preco),
        },
        ctx,
      ),
    [custo, frete, embalagem, outros, margem, preco, ctx],
  );
  const sugerido = n.sugerido === null ? null : Math.ceil(n.sugerido / 100) * 100 - 10; // arredonda para ,90 acima
  const sugeridoFinal = sugerido !== null && n.sugerido !== null && sugerido < n.sugerido ? sugerido + 100 : sugerido;

  const skuBase = (skuManual.trim() || codigoPeca(nome, sufixo)).toUpperCase();
  const grade = gradeVariantes(skuBase, cores, tamanhos);
  const chave = (cor: string | null, tam: string | null) => `${cor ?? ""}|${tam ?? ""}`;
  const totalPecas = grade.reduce((t, v) => t + (Number(qtd[chave(v.cor, v.tamanho)] || 0) || 0), 0);
  const alternarTamanho = (t: string) => setTamanhos((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t].sort((a, b) => TAMANHOS.indexOf(a) - TAMANHOS.indexOf(b))));
  const preencherTodos = (valor: string) => setQtd(Object.fromEntries(grade.map((v) => [chave(v.cor, v.tamanho), valor])));

  const salvar = () => {
    setErroGeral(null);
    const e: Record<string, string> = {};
    if (!nome.trim()) e.nome = "Dê um nome para a peça.";
    if (!preco.trim()) e.preco = "Informe o preço de venda.";
    else if (!reaisParaCentavos(preco)) e.preco = "Preço inválido.";
    if (custo.trim() && reaisParaCentavos(custo) === null) e.custo = "Custo inválido.";
    if (grade.some((v) => !/^\d*$/.test((qtd[chave(v.cor, v.tamanho)] ?? "").trim()))) e.qtd = "Use só números inteiros nas quantidades.";
    setErros(e);
    if (Object.keys(e).length) {
      notificar({ tipo: "erro", texto: Object.values(e)[0]! });
      return;
    }
    iniciar(async () => {
      let caminhos: string[] = [];
      let enviadas: string[] = [];
      try {
        if (fotos.length) setProgresso("Enviando fotos…");
        ({ caminhos, enviadas } = await enviarFotos(uid, fotos, (k, t) => setProgresso(`Enviando foto ${k} de ${t}…`)));
      } catch (err) {
        setProgresso(null);
        const msg = `Não foi possível enviar as fotos (${err instanceof Error ? err.message : "falha na conexão"}). Confira a internet e tente de novo, ou salve sem foto.`;
        setErroGeral(msg);
        notificar({ tipo: "erro", texto: msg });
        return;
      }
      setProgresso("Salvando a peça…");
      const res = await salvarProduto({
        id: null,
        sku: skuBase,
        nome,
        categoria_id: categoriaId,
        fornecedor_id: fornecedorId,
        colecao,
        imagem_url: caminhos[0] ?? null,
        fotos: caminhos,
        custo_aquisicao_centavos: custo,
        frete_rateado_centavos: frete,
        embalagem_centavos: embalagem,
        outros_custos_centavos: outros,
        margem_desejada: margem,
        preco_praticado_centavos: preco,
        ativo: true,
        observacoes,
        variantes: grade.map((v) => ({ id: null, sku: v.sku, tamanho: v.tamanho ?? "", cor: v.cor ?? "", estoque_minimo: minimo, ativo: true, quantidade_inicial: qtd[chave(v.cor, v.tamanho)] ?? "" })),
      });
      setProgresso(null);
      if (!res.ok) {
        await apagarFotos(enviadas);
        setErros(Object.fromEntries(Object.entries(res.campos ?? {}).map(([k, v]) => [k.startsWith("variantes") ? "qtd" : k === "preco_praticado_centavos" ? "preco" : k === "custo_aquisicao_centavos" ? "custo" : k, v])));
        const msg = res.erro.includes("SKU") ? `${res.erro} Mude o código em "Mais opções".` : res.erro;
        setErroGeral(msg);
        notificar({ tipo: "erro", texto: msg });
        return;
      }
      notificar({ tipo: "sucesso", texto: res.mensagem ?? "Peça cadastrada.", link: res.dados ? { href: `/produtos/${res.dados.id}`, rotulo: "Abrir" } : undefined });
      router.push("/produtos");
    });
  };

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        salvar();
      }}
      noValidate
      className="mx-auto flex max-w-2xl flex-col gap-5 pb-28 lg:pb-8"
    >
      {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}

      <Cartao className="space-y-4 p-4 sm:p-5">
        <EditorFotos fotos={fotos} aoMudar={setFotos} aoErro={(m) => notificar({ tipo: "erro", texto: m })} desabilitado={salvando} />
        <Campo rotulo="Nome da peça" value={nome} onChange={(e) => setNome(e.target.value)} obrigatorio erro={erros.nome} placeholder="Ex.: Vestido Midi Linho" autoCapitalize="sentences" className="h-11" />
        <Selecao rotulo="Categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} className="h-11" ajuda={categorias.length === 0 ? <Link href="/configuracoes" className="underline">Criar categorias em Preferências</Link> : undefined}>
          <option value="">Sem categoria</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Selecao>
        <div className="grid grid-cols-2 gap-3">
          <CampoMoeda rotulo="Quanto paguei (custo)" valor={custo} aoMudar={setCusto} erro={erros.custo} className="h-11" />
          <CampoMoeda rotulo="Preço de venda" valor={preco} aoMudar={setPreco} obrigatorio erro={erros.preco} className="h-11" />
        </div>

        {/* Resposta direta: quanto cobrar e quanto sobra */}
        {n.custoPeca !== null && (
          <div className="rounded-xl bg-creme/70 p-3 text-sm">
            {sugeridoFinal !== null ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Preço sugerido: <strong className="numeros">{formatarMoeda(sugeridoFinal)}</strong>
                  {n.minimo !== null && <span className="text-texto-suave"> · mínimo sem prejuízo {formatarMoeda(n.minimo)}</span>}
                </span>
                {reaisParaCentavos(preco) !== sugeridoFinal && (
                  <button type="button" onClick={() => setPreco(centavosParaTexto(sugeridoFinal))} className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-marrom underline">
                    <Wand2 size={13} aria-hidden /> Usar sugerido
                  </button>
                )}
              </div>
            ) : (
              <p className="text-texto-suave">
                Ainda não dá para sugerir o preço: {(n.motivos.find((m) => !m.startsWith("Preço praticado")) ?? "faltam dados da loja.").replace(/\.$/, "")}.{" "}
                <Link href="/configuracoes" className="font-semibold text-marrom underline">
                  Ajustar em Preferências
                </Link>
              </p>
            )}
            {n.praticado !== null && n.lucro !== null && (
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-linha pt-2">
                <BadgeStatus status={n.status} />
                <span>
                  Sobra por peça: <strong className={`numeros ${n.lucro < 0 ? "text-status-prejuizo" : ""}`}>{formatarMoeda(n.lucro)}</strong> ({formatarPercentual(n.margemLucro, 1)})
                </span>
                {n.descontoMaximo !== null && n.descontoMaximo > 0 && <span className="text-xs text-texto-suave">Desconto máximo sem sair da meta: {formatarPercentual(n.descontoMaximo, 0)}</span>}
              </div>
            )}
          </div>
        )}
      </Cartao>

      <Cartao className="space-y-4 p-4 sm:p-5">
        <div>
          <p className="mb-1.5 text-xs font-semibold">Tamanhos</p>
          <div className="grid grid-cols-5 gap-2">
            {TAMANHOS.map((t) => {
              const sel = tamanhos.includes(t);
              return (
                <button key={t} type="button" aria-pressed={sel} onClick={() => alternarTamanho(t)} className={`flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 text-sm font-semibold transition-colors duration-150 ${sel ? "border-marrom bg-marrom text-creme" : "border-linha bg-papel"}`}>
                  {sel && <Check size={13} aria-hidden />}
                  {t}
                </button>
              );
            })}
          </div>
          <div className="mt-2">
            <EntradaChips rotulo="Outros tamanhos (36, 38, Plus Size…)" valores={tamanhos.filter((t) => !TAMANHOS.includes(t))} aoMudar={(v) => setTamanhos([...tamanhos.filter((t) => TAMANHOS.includes(t)), ...v])} placeholder="Digite e toque em Incluir" />
          </div>
        </div>
        <EntradaChips rotulo="Cores (opcional)" valores={cores} aoMudar={setCores} placeholder="Ex.: Preto, Off-white" />

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold">Quantidade</p>
            {grade.length > 1 && (
              <div className="flex items-center gap-1 text-xs">
                <span className="text-texto-suave">Todas com</span>
                {["1", "2", "3"].map((v) => (
                  <button key={v} type="button" onClick={() => preencherTodos(v)} className="flex size-10 items-center justify-center rounded-lg border border-linha font-semibold">
                    {v}
                  </button>
                ))}
              </div>
            )}
          </div>
          {erros.qtd && <p className="mb-1 text-xs text-erro">{erros.qtd}</p>}
          <ul className="divide-y divide-linha rounded-xl border border-linha bg-papel">
            {grade.map((v) => {
              const k = chave(v.cor, v.tamanho);
              return (
                <li key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="text-sm font-semibold">{[v.cor, v.tamanho].filter(Boolean).join(" · ") || "Tamanho único"}</span>
                  <input
                    className={`${CLASSE_ENTRADA} h-11 max-w-20 shrink-0 text-center`}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    value={qtd[k] ?? ""}
                    onChange={(e) => setQtd((q) => ({ ...q, [k]: e.target.value.replace(/\D/g, "") }))}
                    aria-label={`Quantidade ${[v.cor, v.tamanho].filter(Boolean).join(" ") || "da peça"}`}
                  />
                </li>
              );
            })}
          </ul>
          <p className="mt-1.5 text-xs text-texto-suave">
            {totalPecas > 0 ? `${totalPecas} peça${totalPecas === 1 ? "" : "s"} entram no estoque ao salvar.` : "Pode deixar zero e dar entrada depois em Estoque."}
          </p>
        </div>
      </Cartao>

      <details open={mais} onToggle={(e) => setMais(e.currentTarget.open)} className="rounded-xl border border-linha bg-papel">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between px-4 text-sm font-semibold">
          Mais opções (fornecedor, frete, margem, código)
          <ChevronDown size={16} aria-hidden />
        </summary>
        <div className="grid gap-4 border-t border-linha p-4 sm:grid-cols-2">
          <Selecao rotulo="Fornecedor" value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} className="h-11">
            <option value="">Sem fornecedor</option>
            {fornecedores.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </Selecao>
          <Campo rotulo="Coleção" value={colecao} onChange={(e) => setColecao(e.target.value)} placeholder="Ex.: Verão 2027" className="h-11" />
          <CampoMoeda rotulo="Frete por peça" valor={frete} aoMudar={setFrete} className="h-11" />
          <CampoMoeda rotulo="Embalagem" valor={embalagem} aoMudar={setEmbalagem} className="h-11" />
          <CampoMoeda rotulo="Outros custos" valor={outros} aoMudar={setOutros} ajuda="Etiqueta, ajuste, brinde…" className="h-11" />
          <CampoPercentual rotulo="Margem desejada" valor={margem} aoMudar={setMargem} placeholder={decimalParaTextoPercentual(ctx.configuracao.margemPadrao)} ajuda={`Vazio = padrão da loja (${formatarPercentual(ctx.configuracao.margemPadrao, 0)}).`} className="h-11" />
          <Campo rotulo="Avisar quando restar (por tamanho)" value={minimo} inputMode="numeric" onChange={(e) => setMinimo(e.target.value.replace(/\D/g, ""))} className="h-11" />
          <Campo rotulo="Código da peça (SKU)" value={skuManual} onChange={(e) => setSkuManual(e.target.value.toUpperCase())} placeholder={codigoPeca(nome, sufixo)} ajuda="Gerado sozinho. Mude só se já usa outro código na etiqueta." className="h-11" />
          <AreaTexto rotulo="Observações" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} classeEnvoltorio="sm:col-span-2" placeholder="Tecido, modelagem, cuidados…" />
          {grade.length > 0 && <p className="text-xs text-texto-suave sm:col-span-2">Códigos: {grade.map((v) => v.sku).join(", ")}</p>}
        </div>
      </details>

      {/* Botão sempre ao alcance, acima da barra de navegação no celular */}
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-linha bg-papel/95 px-4 py-3 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          {progresso && <span className="text-xs font-semibold text-marrom">{progresso}</span>}
          <Botao type="submit" className="ml-auto h-12 flex-1 text-base sm:flex-none sm:px-8" carregando={salvando}>
            <Save size={17} aria-hidden /> Salvar peça{totalPecas > 0 ? ` e ${totalPecas} no estoque` : ""}
          </Botao>
        </div>
      </div>
    </form>
  );
}
