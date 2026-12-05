/**
 * Monograma oficial DG (caramelo, fundo transparente): funciona sobre a sidebar marrom
 * e sobre o fundo creme, nos temas claro e escuro. Arquivo em public/marca/logo-dg.png.
 */
import Image from "next/image";

interface Props {
  tamanho?: number;
  className?: string;
}

export function Logo({ tamanho = 56, className = "" }: Props) {
  return (
    <Image
      src="/marca/logo-dg.png"
      alt="Dany Gontijo"
      width={tamanho}
      height={tamanho}
      className={className}
      priority
    />
  );
}
