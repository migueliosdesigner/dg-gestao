"use client";

import { ChevronsLeft, ChevronsRight, LogOut, MoreHorizontal, Plus, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { sair } from "@/app/(auth)/login/acoes";
import { Logo } from "@/components/marca/logo";
import { topicoDaTela } from "@/lib/ajuda/conteudo";
import { AJUDA, BARRA_INFERIOR, GRUPOS, MODULOS, moduloAtivo } from "./modulos";
import { BotaoTema } from "./tema";

const CHAVE_MENU = "dg-menu";

/** Lê/escreve se o menu do computador está recolhido (atributo no <html>, aplicado antes da pintura pelo TemaScript). */
function assinarMenu(aoMudar: () => void) {
  const obs = new MutationObserver(aoMudar);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-menu"] });
  return () => obs.disconnect();
}
const lerRecolhido = () => document.documentElement.dataset.menu === "recolhido";

function alternarMenu(recolher: boolean) {
  if (recolher) document.documentElement.dataset.menu = "recolhido";
  else delete document.documentElement.dataset.menu;
  try {
    localStorage.setItem(CHAVE_MENU, recolher ? "recolhido" : "aberto");
  } catch {
    // sem localStorage: vale só nesta aba
  }
}

function Navegacao({ recolhido = false, aoNavegar }: { recolhido?: boolean; aoNavegar?: () => void }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Módulos" className="flex flex-col gap-5">
      {GRUPOS.map((grupo) => (
        <div key={grupo}>
          {recolhido ? (
            <div className="mx-3 mb-2 border-t border-sidebar-linha" aria-hidden />
          ) : (
            <p className="mb-1.5 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-caramelo">{grupo}</p>
          )}
          <ul className="flex flex-col gap-0.5">
            {MODULOS.filter((m) => m.grupo === grupo).map(({ href, nome, icone: Icone }) => {
              const ativo = moduloAtivo(caminho, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={aoNavegar}
                    aria-current={ativo ? "page" : undefined}
                    title={recolhido ? nome : undefined}
                    aria-label={recolhido ? nome : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-150 ${recolhido ? "justify-center" : ""} ${
                      ativo ? "bg-sidebar-ativo text-sidebar-ativo-texto" : "text-sidebar-texto hover:bg-sidebar-linha"
                    }`}
                  >
                    <Icone size={18} strokeWidth={1.8} aria-hidden />
                    {!recolhido && nome}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function BotaoSair({ recolhido = false }: { recolhido?: boolean }) {
  return (
    <form action={sair}>
      <button
        type="submit"
        title={recolhido ? "Sair" : undefined}
        aria-label={recolhido ? "Sair" : undefined}
        className={`inline-flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-sidebar-texto transition-colors hover:bg-sidebar-linha ${recolhido ? "justify-center" : ""}`}
      >
        <LogOut size={17} aria-hidden />
        {!recolhido && "Sair"}
      </button>
    </form>
  );
}

/** Ajuda contextual: abre a central já no tema da tela atual. */
function linkAjuda(caminho: string) {
  const t = topicoDaTela(caminho);
  return t ? `${AJUDA.href}?t=${t}` : AJUDA.href;
}

function AjudaCelular() {
  const caminho = usePathname();
  return (
    <Link href={linkAjuda(caminho)} className="flex size-11 items-center justify-center rounded-lg text-sidebar-texto hover:bg-sidebar-linha" aria-label="Ajuda">
      <AJUDA.icone size={20} aria-hidden />
    </Link>
  );
}

function LinkAjuda({ recolhido = false, aoNavegar }: { recolhido?: boolean; aoNavegar?: () => void }) {
  const caminho = usePathname();
  const ativo = moduloAtivo(caminho, AJUDA.href);
  return (
    <Link
      href={linkAjuda(caminho)}
      onClick={aoNavegar}
      title={recolhido ? AJUDA.nome : undefined}
      aria-label={recolhido ? AJUDA.nome : undefined}
      className={`inline-flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${recolhido ? "justify-center" : ""} ${
        ativo ? "bg-sidebar-ativo text-sidebar-ativo-texto" : "text-sidebar-texto hover:bg-sidebar-linha"
      }`}
    >
      <AJUDA.icone size={17} aria-hidden />
      {!recolhido && AJUDA.nome}
    </Link>
  );
}

/** Menu lateral do computador, recolhível. */
function MenuComputador({ email }: { email: string | null }) {
  const recolhido = useSyncExternalStore(assinarMenu, lerRecolhido, () => false);
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--largura-menu)] flex-col bg-sidebar px-3 py-5 transition-[width] duration-200 lg:flex">
      <div className={`flex flex-col items-center gap-1 pb-4 text-center ${recolhido ? "" : "pt-1"}`}>
        <Logo tamanho={recolhido ? 36 : 52} />
        {!recolhido && <p className="text-xs text-sidebar-suave">DG Concept · Gestão</p>}
      </div>
      <Link
        href="/pdv"
        title={recolhido ? "Nova venda" : undefined}
        aria-label={recolhido ? "Nova venda" : undefined}
        className="mb-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-sidebar-ativo px-3 text-sm font-semibold text-sidebar-ativo-texto transition-opacity hover:opacity-90"
      >
        <Plus size={18} aria-hidden />
        {!recolhido && "Nova venda"}
      </Link>
      <div className="-mx-1 flex-1 overflow-y-auto px-1 pb-4">
        <Navegacao recolhido={recolhido} />
      </div>
      <div className="flex flex-col gap-0.5 border-t border-sidebar-linha pt-3">
        {email && !recolhido && (
          <p className="truncate px-3 pb-1 text-xs text-sidebar-suave" title={email}>
            {email}
          </p>
        )}
        <BotaoTema className={`min-h-10 text-sidebar-texto hover:bg-sidebar-linha ${recolhido ? "justify-center [&>span]:sr-only" : ""}`} />
        <LinkAjuda recolhido={recolhido} />
        <BotaoSair recolhido={recolhido} />
        <button
          type="button"
          onClick={() => alternarMenu(!recolhido)}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-xs text-sidebar-suave transition-colors hover:bg-sidebar-linha ${recolhido ? "justify-center" : ""}`}
          aria-label={recolhido ? "Abrir menu" : "Recolher menu"}
        >
          {recolhido ? <ChevronsRight size={17} aria-hidden /> : <ChevronsLeft size={17} aria-hidden />}
          {!recolhido && "Recolher menu"}
        </button>
      </div>
    </aside>
  );
}

/** Celular: barra inferior com Início, Estoque, Vender (destaque), Clientes e Mais. */
function BarraInferior({ email }: { email: string | null }) {
  const caminho = usePathname();
  const [mais, setMais] = useState(false);
  const fixos = BARRA_INFERIOR.map((h) => MODULOS.find((m) => m.href === h)!);
  const naBarra = new Set<string>(BARRA_INFERIOR);
  const maisAtivo = !fixos.some((m) => moduloAtivo(caminho, m.href));

  // Trava a rolagem do fundo enquanto o "Mais" está aberto
  useEffect(() => {
    if (!mais) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, [mais]);

  const item = (href: string, nome: string, Icone: (typeof MODULOS)[number]["icone"], ativo: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={ativo ? "page" : undefined}
      className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold transition-colors ${ativo ? "text-sidebar-ativo" : "text-sidebar-suave"}`}
    >
      <Icone size={22} strokeWidth={ativo ? 2.2 : 1.8} aria-hidden />
      {nome}
    </Link>
  );

  return (
    <>
      <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-40 border-t border-sidebar-linha bg-sidebar pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto flex max-w-lg items-stretch px-1">
          {item(fixos[0]!.href, fixos[0]!.nome, fixos[0]!.icone, moduloAtivo(caminho, fixos[0]!.href))}
          {item(fixos[1]!.href, fixos[1]!.nome, fixos[1]!.icone, moduloAtivo(caminho, fixos[1]!.href))}
          <Link
            href="/pdv"
            aria-current={moduloAtivo(caminho, "/pdv") ? "page" : undefined}
            className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold text-sidebar-texto"
          >
            <span className="-mt-5 flex size-13 items-center justify-center rounded-full border-4 border-sidebar bg-sidebar-ativo text-sidebar-ativo-texto shadow-md">
              <Plus size={26} strokeWidth={2.4} aria-hidden />
            </span>
            Vender
          </Link>
          {item(fixos[3]!.href, fixos[3]!.nome, fixos[3]!.icone, moduloAtivo(caminho, fixos[3]!.href))}
          <button
            type="button"
            onClick={() => setMais(true)}
            aria-expanded={mais}
            aria-controls="menu-mais"
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold ${maisAtivo || mais ? "text-sidebar-ativo" : "text-sidebar-suave"}`}
          >
            <MoreHorizontal size={22} aria-hidden />
            Mais
          </button>
        </div>
      </nav>

      {mais && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Mais opções">
          <button type="button" className="animar-fundo absolute inset-0 bg-black/45" aria-label="Fechar" onClick={() => setMais(false)} />
          <div id="menu-mais" className="animar-folha absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-sidebar px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-sidebar-linha" aria-hidden />
            <div className="mb-2 flex items-center justify-between">
              <p className="font-serif text-xl text-sidebar-texto">Mais opções</p>
              <button type="button" onClick={() => setMais(false)} className="flex size-11 items-center justify-center rounded-lg text-sidebar-texto hover:bg-sidebar-linha" aria-label="Fechar">
                <X size={20} aria-hidden />
              </button>
            </div>
            {GRUPOS.map((grupo) => {
              const lista = MODULOS.filter((m) => m.grupo === grupo && !naBarra.has(m.href));
              if (lista.length === 0) return null;
              return (
                <div key={grupo} className="mb-3">
                  <p className="mb-1 px-1 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-caramelo">{grupo}</p>
                  <ul className="grid grid-cols-2 gap-2">
                    {lista.map(({ href, nome, icone: Icone, dica }) => {
                      const ativo = moduloAtivo(caminho, href);
                      return (
                        <li key={href}>
                          <Link
                            href={href}
                            onClick={() => setMais(false)}
                            className={`flex min-h-16 items-start gap-2.5 rounded-xl p-3 ${ativo ? "bg-sidebar-ativo text-sidebar-ativo-texto" : "bg-sidebar-linha text-sidebar-texto"}`}
                          >
                            <Icone size={20} className="mt-0.5 shrink-0" aria-hidden />
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold leading-tight">{nome}</span>
                              <span className={`block text-[0.7rem] leading-snug ${ativo ? "opacity-80" : "text-sidebar-suave"}`}>{dica}</span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            <div className="mt-2 flex flex-col gap-0.5 border-t border-sidebar-linha pt-3">
              {email && <p className="truncate px-3 pb-1 text-xs text-sidebar-suave">{email}</p>}
              <LinkAjuda aoNavegar={() => setMais(false)} />
              <BotaoTema className="min-h-11 text-sidebar-texto hover:bg-sidebar-linha" />
              <BotaoSair />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function Sidebar({ email }: { email: string | null }) {
  return (
    <>
      <MenuComputador email={email} />

      {/* Celular: topo discreto com a marca; navegação fica embaixo, ao alcance do polegar */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-sidebar px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2 text-sidebar-texto">
          <Logo tamanho={32} />
          <span className="font-serif text-lg">DG Concept</span>
        </Link>
        <AjudaCelular />
      </header>

      <BarraInferior email={email} />
    </>
  );
}
