import { Aviso } from "@/components/ui/aviso";
import { traduzirErroBanco } from "@/lib/acoes";
import { ErroDados } from "@/lib/dados/loja";

/** Mostra um erro de carregamento de forma clara (ex.: migrations não aplicadas). */
export function FalhaCarregamento({ erro }: { erro: unknown }) {
  const codigo = erro instanceof ErroDados ? erro.codigo : undefined;
  const mensagem = codigo ? traduzirErroBanco({ code: codigo }) : "Não foi possível carregar os dados. Confira a conexão e recarregue a página.";
  return (
    <div className="mx-auto mt-6 max-w-xl">
      <Aviso tipo="erro" titulo="Não foi possível carregar esta página">
        {mensagem}
      </Aviso>
    </div>
  );
}
