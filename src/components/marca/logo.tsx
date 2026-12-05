/**
 * Monograma DG. Enquanto os arquivos oficiais do logo não estão em public/marca/,
 * desenhamos o monograma com a tipografia da marca (Playfair Display): "D" fino,
 * "G" deslocado para baixo e o traço curvo por cima, como na vitrine e no editor do catálogo.
 *
 * Para usar os PNGs oficiais: salve public/marca/logo-escuro.png (logo marrom, para fundo claro)
 * e public/marca/logo-claro.png (logo claro, para fundo escuro) e troque USAR_ARQUIVOS para true.
 */
import Image from "next/image";

const USAR_ARQUIVOS = false;

interface Props {
  /** "adaptavel" segue o tema; "sobre-escuro" é para fundos escuros (sidebar). */
  fundo?: "adaptavel" | "sobre-escuro";
  tamanho?: number;
  className?: string;
}

export function Logo({ fundo = "adaptavel", tamanho = 56, className = "" }: Props) {
  if (USAR_ARQUIVOS) {
    if (fundo === "sobre-escuro") {
      return <Image src="/marca/logo-claro.png" alt="Dany Gontijo" width={tamanho} height={tamanho} className={className} priority />;
    }
    return (
      <>
        <Image src="/marca/logo-escuro.png" alt="Dany Gontijo" width={tamanho} height={tamanho} className={`dark:hidden ${className}`} priority />
        <Image src="/marca/logo-claro.png" alt="" width={tamanho} height={tamanho} className={`hidden dark:block ${className}`} priority />
      </>
    );
  }

  const cor = fundo === "sobre-escuro" ? "text-caramelo" : "text-marrom";
  return (
    <svg
      viewBox="0 0 64 64"
      width={tamanho}
      height={tamanho}
      role="img"
      aria-label="Dany Gontijo"
      className={`${cor} ${className}`}
    >
      <path d="M9 16 C 17 8, 27 9, 33 13 S 49 17, 57 11" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      <text x="13" y="41" fontFamily="var(--font-serif)" fontSize="27" fontWeight="400" fill="currentColor">
        D
      </text>
      <text x="27" y="52" fontFamily="var(--font-serif)" fontSize="27" fontWeight="400" fill="currentColor">
        G
      </text>
    </svg>
  );
}
