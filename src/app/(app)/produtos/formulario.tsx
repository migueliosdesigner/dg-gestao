"use client";

import { Camera, Copy, Plus, Save, Trash2, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Miniatura } from "@/components/produtos/miniatura";
import { Aviso } from "@/components/ui/aviso";
import { BadgeStatus } from "@/components/ui/badge-status";
import { Botao } from "@/components/ui/botao";
import { CabecalhoCartao, Cartao } from "@/components/ui/cartao";
import { AreaTexto, CaixaMarcacao, Campo, CampoMoeda, CampoPercentual, CLASSE_ENTRADA, Selecao, centavosParaTexto, decimalParaTextoPercentual } from "@/components/ui/campo";
import { useNotificar } from "@/components/ui/notificacoes";
import { Selo } from "@/components/ui/selo";
import { ValorCalculado } from "@/components/ui/valor-calculado";
import { arredondarCentavos } from "@/lib/financeiro/decimal";
import { montarContextoLoja, precificarProduto, type ContextoLojaEntrada } from "@/lib/financeiro/contexto";
import { formatarMoeda, formatarMultiplicador, formatarPercentual, percentualParaDecimal, reaisParaCentavos } from "@/lib/formatos";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { LinhaProduto, LinhaVariante } from "@/lib/dados/mapeadores";
import { salvarProduto } from "./acoes";

interface VarianteForm {
  chave: string;
  id: string | null;
  sku: string;
  tamanho: string;
  cor: string;
  estoque_minimo: string;
  ativo: boolean;
  saldo: number;
  /** Só em variantes novas: quantas peças já entram no estoque ao salvar. */
  quantidade: string;
}

interface Props {
  uid: string;
  produto: LinhaProduto | null;
  variantes: (LinhaVariante & { saldo: number })[];
  foto: string | null;
  entradas: ContextoLojaEntrada;
  categorias: { id: string; nome: string }[];
  fornecedores: { id: string; nome: string }[];
}

const novaChave = () => Math.random().toString(36).slice(2);
const TAMANHOS_PADRAO = "PP, P, M, G, GG";

/** Reduz a foto para no máximo 1200 px e WebP antes de enviar (o bucket aceita até 5 MB). */
async function prepararFoto(arquivo: File): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error("Não foi possível converter a foto."))), "image/webp", 0.85));
}

export function FormularioProduto({ uid, produto: p, variantes: varsIniciais, foto: fotoInicial, entradas, categorias, fornecedores }: Props) {
  const router = useRouter();
  const notificar = useNotificar();
  const [salvando, iniciar] = useTransition();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  const [nome, setNome] = useState(p?.nome ?? "");
  const [sku, setSku] = useState(p?.sku ?? "");
  const [categoriaId, setCategoriaId] = useState(p?.categoria_id ?? "");
  const [fornecedorId, setFornecedorId] = useState(p?.fornecedor_id ?? "");
  const [colecao, setColecao] = useState(p?.colecao ?? "");
  const [ativo, setAtivo] = useState(p?.ativo ?? true);
  const [observacoes, setObservacoes] = useState(p?.observacoes ?? "");
  const [custo, setCusto] = useState(centavosParaTexto(p?.custo_aquisicao_centavos ?? null));
  const [frete, setFrete] = useState(centavosParaTexto(p ? Number(p.frete_rateado_centavos) || null : null));
  const [embalagem, setEmbalagem] = useState(centavosParaTexto(p ? Number(p.embalagem_centavos) || null : null));
  const [outros, setOutros] = useState(centavosParaTexto(p ? Number(p.outros_custos_centavos) || null : null));
  const [margem, setMargem] = useState(p?.margem_desejada != null ? decimalParaTextoPercentual(Number(p.margem_desejada)) : "");
  const [preco, setPreco] = useState(centavosParaTexto(p?.preco_praticado_centavos ?? null));
  const [imagem, setImagem] = useState<string | null>(p?.imagem_url ?? null);
  const [fotoPrevia, setFotoPrevia] = useState<string | null>(fotoInicial);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const entradaFoto = useRef<HTMLInputElement>(null);
  const [tamanhos, setTamanhos] = useState(TAMANHOS_PADRAO);
  const [variantes, setVariantes] = useState<VarianteForm[]>(
    varsIniciais.length > 0
      ? varsIniciais.map((v) => ({ chave: v.id, id: v.id, sku: v.sku, tamanho: v.tamanho ?? "", cor: v.cor ?? "", estoque_minimo: String(v.estoque_minimo), ativo: v.ativo, saldo: v.saldo, quantidade: "" }))
      : [{ chave: novaChave(), id: null, sku: "", tamanho: "", cor: "", estoque_minimo: "0", ativo: true, saldo: 0, quantidade: "" }],
  );

  // Preço ao vivo, com o mesmo motor do servidor
  const ctx = useMemo(() => montarContextoLoja(entradas), [entradas]);
  const margemPadrao = ctx.configuracao.margemPadrao;
  const r = useMemo(
    () =>
      precificarProduto(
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
  const sugeridoTeto = r.exato.precoSugerido ? Math.ceil(r.exato.precoSugerido.toNumber()) : null;

  const mudarVariante = (chave: string, campo: keyof VarianteForm, valor: string | boolean) =>
    setVariantes((vs) => vs.map((v) => (v.chave === chave ? { ...v, [campo]: valor } : v)));
  const removerVariante = (v: VarianteForm) => {
    if (variantes.length === 1) return notificar({ tipo: "erro", texto: "O produto precisa de pelo menos um tamanho/cor." });
    if (v.saldo !== 0 && !window.confirm(`${v.sku || "Esta variante"} tem ${v.saldo} em estoque. Remover da lista? (Se já teve movimento, ela será desativada, não apagada.)`)) return;
    setVariantes((vs) => vs.filter((x) => x.chave !== v.chave));
  };
  const gerarPorTamanho = () => {
    const base = sku.trim().toUpperCase();
    if (!base) return setErros((e) => ({ ...e, sku: "Informe o SKU do produto para gerar os códigos." }));
    const lista = tamanhos.split(/[,;/]/).map((t) => t.trim().toUpperCase()).filter(Boolean);
    if (lista.length === 0) return;
    const existentes = new Set(variantes.map((v) => v.tamanho.toUpperCase()));
    const vazias = variantes.filter((v) => !v.id && !v.sku && !v.tamanho);
    const mantidas = variantes.filter((v) => !vazias.includes(v));
    const novas = lista
      .filter((t) => !existentes.has(t))
      .map((t) => ({ chave: novaChave(), id: null, sku: `${base}-${t}`, tamanho: t, cor: "", estoque_minimo: "0", ativo: true, saldo: 0, quantidade: "" }));
    setVariantes([...mantidas, ...novas].length > 0 ? [...mantidas, ...novas] : variantes);
  };

  const enviarFoto = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) return notificar({ tipo: "erro", texto: "Escolha um arquivo de imagem (JPG, PNG ou WebP)." });
    setEnviandoFoto(true);
    try {
      const blob = await prepararFoto(arquivo);
      const caminho = `${uid}/${crypto.randomUUID()}.webp`;
      const { error } = await criarClienteNavegador().storage.from("produtos").upload(caminho, blob, { contentType: "image/webp", upsert: false });
      if (error) throw error;
      setImagem(caminho);
      setFotoPrevia(URL.createObjectURL(blob));
      notificar({ tipo: "sucesso", texto: "Foto enviada. Salve o produto para confirmar." });
    } catch (e) {
      notificar({ tipo: "erro", texto: `Não foi possível enviar a foto: ${e instanceof Error ? e.message : "erro desconhecido"}.` });
    } finally {
      setEnviandoFoto(false);
      if (entradaFoto.current) entradaFoto.current.value = "";
    }
  };

  const salvar = () => {
    setErroGeral(null);
    iniciar(async () => {
      const res = await salvarProduto({
        id: p?.id ?? null,
        sku,
        nome,
        categoria_id: categoriaId,
        fornecedor_id: fornecedorId,
        colecao,
        imagem_url: imagem,
        custo_aquisicao_centavos: custo,
        frete_rateado_centavos: frete,
        embalagem_centavos: embalagem,
        outros_custos_centavos: outros,
        margem_desejada: margem,
        preco_praticado_centavos: preco,
        ativo,
        observacoes,
        variantes: variantes.map((v) => ({ id: v.id, sku: v.sku, tamanho: v.tamanho, cor: v.cor, estoque_minimo: v.estoque_minimo, ativo: v.ativo, quantidade_inicial: v.id ? "" : v.quantidade })),
      });
      if (!res.ok) {
        setErros(res.campos ?? {});
        setErroGeral(res.erro);
        if (!res.campos) notificar({ tipo: "erro", texto: res.erro });
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      setErros({});
      notificar({ tipo: "sucesso", texto: res.mensagem ?? "Produto salvo." });
      if (!p && res.dados) router.replace(`/produtos/${res.dados.id}`);
      else router.refresh();
    });
  };

  const linhaResumo = (rotulo: string, valor: string, forte = false) => (
    <div className="flex justify-between gap-2">
      <dt className="text-texto-suave">{rotulo}</dt>
      <dd className={`numeros ${forte ? "font-semibold" : ""}`}>{valor}</dd>
    </div>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
      noValidate
      className="grid items-start gap-5 pb-20 lg:grid-cols-[minmax(0,1fr)_340px] lg:pb-0"
    >
      <div className="flex min-w-0 flex-col gap-5">
        {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}

        <Cartao>
          <CabecalhoCartao titulo="Identificação" />
          <div className="grid gap-4 p-5 sm:grid-cols-[auto_1fr]">
            <div className="flex flex-col items-center gap-2">
              <Miniatura src={fotoPrevia} nome={nome || "Produto"} tamanho={96} />
              <input ref={entradaFoto} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" id="foto-produto" onChange={(e) => enviarFoto(e.target.files?.[0])} />
              <label htmlFor="foto-produto" className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-marrom hover:underline">
                <Camera size={13} aria-hidden /> {enviandoFoto ? "Enviando…" : imagem ? "Trocar foto" : "Adicionar foto"}
              </label>
              {imagem && (
                <button
                  type="button"
                  className="text-xs text-texto-suave hover:text-status-prejuizo"
                  onClick={() => {
                    setImagem(null);
                    setFotoPrevia(null);
                  }}
                >
                  Remover foto
                </button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Nome da peça" value={nome} onChange={(e) => setNome(e.target.value)} obrigatorio erro={erros.nome} classeEnvoltorio="sm:col-span-2" placeholder="Ex.: Vestido Midi Linho Helena" />
              <Campo rotulo="SKU (código)" value={sku} onChange={(e) => setSku(e.target.value.toUpperCase())} obrigatorio erro={erros.sku} placeholder="Ex.: DG-VES-014" />
              <Campo rotulo="Coleção" value={colecao} onChange={(e) => setColecao(e.target.value)} erro={erros.colecao} placeholder="Ex.: Verão 2027" />
              <Selecao rotulo="Categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} erro={erros.categoria_id} ajuda={categorias.length === 0 ? "Crie categorias em Configurações." : undefined}>
                <option value="">Sem categoria</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </Selecao>
              <Selecao rotulo="Fornecedor" value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} erro={erros.fornecedor_id}>
                <option value="">Sem fornecedor</option>
                {fornecedores.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </Selecao>
              <div className="sm:col-span-2">
                <CaixaMarcacao rotulo="Produto ativo" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} ajuda="Inativos saem do PDV e dos indicadores, mas o histórico fica." />
              </div>
            </div>
          </div>
        </Cartao>

        <Cartao>
          <CabecalhoCartao titulo="Custos da peça" descricao="Valores por unidade. Só o custo de compra é obrigatório para calcular o preço." />
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <CampoMoeda rotulo="Custo de compra" valor={custo} aoMudar={setCusto} erro={erros.custo_aquisicao_centavos} />
            <CampoMoeda rotulo="Frete rateado" valor={frete} aoMudar={setFrete} erro={erros.frete_rateado_centavos} />
            <CampoMoeda rotulo="Embalagem" valor={embalagem} aoMudar={setEmbalagem} erro={erros.embalagem_centavos} />
            <CampoMoeda rotulo="Outros custos" valor={outros} aoMudar={setOutros} erro={erros.outros_custos_centavos} ajuda="Etiqueta, ajuste, brinde…" />
          </div>
        </Cartao>

        <Cartao>
          <CabecalhoCartao titulo="Preço" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <CampoPercentual
              rotulo="Margem de lucro desejada"
              valor={margem}
              aoMudar={setMargem}
              erro={erros.margem_desejada}
              placeholder={decimalParaTextoPercentual(margemPadrao)}
              ajuda={`Vazio = margem padrão da loja (${formatarPercentual(margemPadrao, 0)}).`}
            />
            <div>
              <CampoMoeda rotulo="Preço praticado (etiqueta)" valor={preco} aoMudar={setPreco} obrigatorio erro={erros.preco_praticado_centavos} />
              {sugeridoTeto !== null && reaisParaCentavos(preco) !== sugeridoTeto && (
                <button type="button" onClick={() => setPreco(centavosParaTexto(sugeridoTeto))} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-marrom hover:underline">
                  <Wand2 size={12} aria-hidden /> Usar o sugerido ({formatarMoeda(sugeridoTeto)})
                </button>
              )}
            </div>
          </div>
        </Cartao>

        <Cartao>
          <CabecalhoCartao titulo="Tamanhos e cores" descricao="Cada combinação é uma unidade de estoque com código próprio." />
          <div className="flex flex-wrap items-end gap-2 border-b border-linha px-5 py-3">
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-texto-suave">
              Gerar por tamanho
              <input className={CLASSE_ENTRADA} value={tamanhos} onChange={(e) => setTamanhos(e.target.value)} placeholder={TAMANHOS_PADRAO} />
            </label>
            <Botao variante="secundario" onClick={gerarPorTamanho}>
              <Copy size={14} aria-hidden /> Gerar
            </Botao>
          </div>
          {erros.variantes && <p className="px-5 pt-3 text-sm text-erro">{erros.variantes}</p>}
          <ul className="divide-y divide-linha">
            {variantes.map((v, i) => (
              <li key={v.chave} className={`grid grid-cols-2 gap-2 px-5 py-3 sm:grid-cols-[1.3fr_0.7fr_0.9fr_0.7fr_0.7fr_auto_auto] sm:items-end ${v.ativo ? "" : "opacity-60"}`}>
                <Campo rotulo="SKU" value={v.sku} onChange={(e) => mudarVariante(v.chave, "sku", e.target.value.toUpperCase())} erro={erros[`variantes.${i}.sku`]} classeEnvoltorio="col-span-2 sm:col-span-1" />
                <Campo rotulo="Tamanho" value={v.tamanho} onChange={(e) => mudarVariante(v.chave, "tamanho", e.target.value)} erro={erros[`variantes.${i}.tamanho`]} />
                <Campo rotulo="Cor" value={v.cor} onChange={(e) => mudarVariante(v.chave, "cor", e.target.value)} erro={erros[`variantes.${i}.cor`]} />
                {v.id ? (
                  <div className="flex h-10 items-end pb-2 text-xs text-texto-suave sm:items-center sm:pb-0" title="Para somar peças, use Estoque → Entrada">
                    Em estoque: <strong className="ml-1 text-texto">{v.saldo}</strong>
                  </div>
                ) : (
                  <Campo rotulo="Quantidade" value={v.quantidade} inputMode="numeric" placeholder="0" onChange={(e) => mudarVariante(v.chave, "quantidade", e.target.value)} erro={erros[`variantes.${i}.quantidade_inicial`]} />
                )}
                <Campo rotulo="Est. mínimo" value={v.estoque_minimo} inputMode="numeric" onChange={(e) => mudarVariante(v.chave, "estoque_minimo", e.target.value)} erro={erros[`variantes.${i}.estoque_minimo`]} />
                <div className="flex h-10 items-center gap-3 text-xs text-texto-suave">
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={v.ativo} onChange={(e) => mudarVariante(v.chave, "ativo", e.target.checked)} className="size-4 accent-marrom" />
                    Ativa
                  </label>
                </div>
                <button type="button" onClick={() => removerVariante(v)} className="flex h-10 items-center justify-center rounded p-1.5 text-texto-suave hover:bg-creme hover:text-status-prejuizo" aria-label={`Remover ${v.sku || "variante"}`}>
                  <Trash2 size={15} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <div className="px-5 py-3">
            <Botao
              variante="fantasma"
              tamanho="sm"
              onClick={() => setVariantes((vs) => [...vs, { chave: novaChave(), id: null, sku: sku ? `${sku}-` : "", tamanho: "", cor: "", estoque_minimo: "0", ativo: true, saldo: 0, quantidade: "" }])}
            >
              <Plus size={14} aria-hidden /> Adicionar variante
            </Botao>
          </div>
        </Cartao>

        <Cartao>
          <div className="p-5">
            <AreaTexto rotulo="Observações" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Tecido, modelagem, cuidados…" />
          </div>
        </Cartao>
      </div>

      {/* Resumo ao vivo */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
        <Cartao className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-marrom">Formação do preço</h2>
            <Selo tipo="estimado" />
          </div>
          <div className="rounded-xl bg-calculado p-4">
            <p className="text-xs text-texto-suave">Preço sugerido</p>
            <p className="numeros font-serif text-4xl font-semibold text-marrom">{formatarMoeda(r.centavos.precoSugerido)}</p>
            <p className="mt-1 text-xs text-texto-suave">Para {formatarPercentual(r.exato.m.toNumber(), 0)} de lucro sobre o preço</p>
          </div>
          <dl className="mt-4 space-y-1.5 text-sm">
            {linhaResumo("Custos diretos (CD)", formatarMoeda(r.centavos.custosDiretos))}
            {ctx.taxaFixaVendaCentavos > 0 && <p className="text-xs text-texto-suave">Inclui {formatarMoeda(ctx.taxaFixaVendaCentavos)} de taxa fixa por venda.</p>}
            {ctx.rateio.metodo === "valor_por_peca" && ctx.rateio.valorPorPecaCentavos && (
              <p className="text-xs text-texto-suave">Inclui {formatarMoeda(arredondarCentavos(ctx.rateio.valorPorPecaCentavos))} de despesas fixas por peça.</p>
            )}
            {linhaResumo("Taxas e impostos (DV)", formatarPercentual(ctx.dv.toNumber()))}
            {ctx.rateio.metodo === "percentual" && linhaResumo("Rateio fixo (RF)", formatarPercentual(ctx.rateio.rf?.toNumber() ?? null))}
            {linhaResumo("Preço mínimo (lucro zero)", formatarMoeda(r.centavos.precoMinimo))}
          </dl>
          <hr className="my-4 border-linha" />
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-texto-suave">No preço praticado</p>
          <dl className="space-y-1.5 text-sm">
            {linhaResumo("Lucro por peça", formatarMoeda(r.centavos.lucroEstimado), true)}
            {linhaResumo("Margem de lucro", formatarPercentual(r.razoes.margemLucro, 1))}
            {linhaResumo("Markup", formatarMultiplicador(r.razoes.markupMultiplicador))}
            {linhaResumo("Margem de contribuição", formatarMoeda(r.centavos.margemContribuicao))}
            {linhaResumo("Custo máximo de compra", formatarMoeda(r.centavos.custoMaximoAquisicao))}
          </dl>
          <div className="mt-4">
            <BadgeStatus status={r.status} />
            {r.motivos.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-texto-suave">
                {r.motivos.map((m) => (
                  <li key={m}>• {m}</li>
                ))}
              </ul>
            )}
          </div>
        </Cartao>
        <ValorCalculado rotulo="Fórmula" valor="CD ÷ (1 − DV − RF − M)" formula="Preço sugerido = custos diretos divididos por (1 − taxas − rateio fixo − margem). Veja docs/FORMULAS.md." />
        <Botao type="submit" carregando={salvando} className="hidden w-full lg:inline-flex">
          <Save size={16} aria-hidden /> {p ? "Salvar alterações" : "Cadastrar produto"}
        </Botao>
      </aside>

      {/* Celular: preço sugerido e botão sempre à mão */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-linha bg-papel/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="min-w-0 flex-1">
          <p className="text-[0.65rem] text-texto-suave">Sugerido</p>
          <p className="numeros truncate font-serif text-xl font-semibold text-marrom">{formatarMoeda(r.centavos.precoSugerido)}</p>
        </div>
        <BadgeStatus status={r.status} />
        <Botao type="submit" carregando={salvando}>
          <Save size={16} aria-hidden /> Salvar
        </Botao>
      </div>
    </form>
  );
}
