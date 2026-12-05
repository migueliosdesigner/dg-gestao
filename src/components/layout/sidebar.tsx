"use client";

import { LogOut, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { sair } from "@/app/(auth)/login/acoes";
import { Logo } from "@/components/marca/logo";
import { MODULOS } from "./modulos";
import { BotaoTema } from "./tema";

function Navegacao({ aoNavegar }: { aoNavegar?: () => void }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Módulos" className="flex flex-col gap-1">
      {MODULOS.map(({ href, nome, icone: Icone }) => {
        const ativo = caminho === href || caminho.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={aoNavegar}
            aria-current={ativo ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              ativo
                ? "bg-sidebar-ativo text-sidebar-ativo-texto"
                : "text-sidebar-texto hover:bg-sidebar-linha"
            }`}
          >
            <Icone size={18} strokeWidth={1.6} aria-hidden />
            {nome}
          </Link>
        );
      })}
    </nav>
  );
}

function Rodape({ email }: { email: string | null }) {
  return (
    <div className="flex flex-col gap-1 border-t border-sidebar-linha pt-4">
      {email && (
        <p className="truncate px-3 pb-1 text-xs text-sidebar-suave" title={email}>
          {email}
        </p>
      )}
      <BotaoTema className="text-sidebar-texto hover:bg-sidebar-linha" />
      <form action={sair}>
        <button
          type="submit"
          className="inline-flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-sidebar-texto transition-colors hover:bg-sidebar-linha"
        >
          <LogOut size={16} aria-hidden />
          Sair
        </button>
      </form>
    </div>
  );
}

function Marca() {
  return (
    <div className="flex flex-col items-center gap-1 pb-6 pt-2 text-center">
      <Logo fundo="sobre-escuro" tamanho={60} />
      <p className="text-sm text-sidebar-suave">Gestão da loja</p>
    </div>
  );
}

export function Sidebar({ email }: { email: string | null }) {
  const [aberta, setAberta] = useState(false);

  return (
    <>
      {/* Desktop: fixa à esquerda */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar px-5 py-6 lg:flex">
        <Marca />
        <div className="mb-4 border-t border-sidebar-linha" />
        <div className="flex-1 overflow-y-auto">
          <Navegacao />
        </div>
        <Rodape email={email} />
      </aside>

      {/* Celular: barra no topo + gaveta */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-sidebar px-4 py-3 lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2 text-sidebar-texto">
          <Logo fundo="sobre-escuro" tamanho={36} />
          <span className="font-serif text-lg">DG Gestão</span>
        </Link>
        <button
          type="button"
          onClick={() => setAberta(true)}
          className="rounded-lg p-2 text-sidebar-texto hover:bg-sidebar-linha"
          aria-label="Abrir menu"
          aria-expanded={aberta}
          aria-controls="menu-celular"
        >
          <Menu size={22} aria-hidden />
        </button>
      </header>

      {aberta && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Fechar menu" onClick={() => setAberta(false)} />
          <aside id="menu-celular" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-sidebar px-5 py-5">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setAberta(false)}
                className="rounded-lg p-2 text-sidebar-texto hover:bg-sidebar-linha"
                aria-label="Fechar menu"
              >
                <X size={20} aria-hidden />
              </button>
            </div>
            <Marca />
            <div className="flex-1 overflow-y-auto">
              <Navegacao aoNavegar={() => setAberta(false)} />
            </div>
            <Rodape email={email} />
          </aside>
        </div>
      )}
    </>
  );
}
