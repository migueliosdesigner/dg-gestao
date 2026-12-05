import { Aviso } from "@/components/ui/aviso";
import { traduzirErroBanco } from "@/lib/acoes";
import { ErroDados } from "@/lib/dados/loja";

/** Mostra um erro de carregamento de forma clara (ex.: migrations não aplicadas), com o detalhe técnico para suporte. */
export function FalhaCarregamento({ erro }: { erro: unknown }) {
  console.error("[FalhaCarregamento]", erro);
  const codigo = erro instanceof ErroDados ? erro.codigo : undefined;
  const mensagem = codigo ? traduzirErroBanco({ code: codigo }) : "Não foi possível carregar os dados. Confira a conexão e recarregue a página.";
  const detalhe = erro instanceof Error ? `${codigo ? `${codigo} · ` : ""}${erro.message}` : String(erro);
  return (
    <div className="mx-auto mt-6 max-w-xl">
      <Aviso tipo="erro" titulo="Não foi possível carregar esta página">
        {mensagem}
        <span className="mt-2 block break-words text-xs opacity-70">Detalhe técnico: {detalhe}</span>
      </Aviso>
    </div>
  );
}
