import DecimalBase from "decimal.js";

/**
 * Instância isolada do decimal.js para o motor financeiro.
 * Precisão alta nos cálculos intermediários; arredondamento só no fim.
 */
export const Decimal = DecimalBase.clone({
  precision: 40,
  rounding: DecimalBase.ROUND_HALF_UP,
});
export type Decimal = InstanceType<typeof Decimal>;

export type Numero = Decimal | number | string;

export const ZERO = new Decimal(0);
export const UM = new Decimal(1);

export function dec(valor: Numero): Decimal {
  return new Decimal(valor);
}

/** Arredonda um valor em centavos (possivelmente fracionário) para centavos inteiros, meio para cima. */
export function arredondarCentavos(valorEmCentavos: Decimal): number {
  return valorEmCentavos.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/** Divisão segura: denominador <= 0 (ou ausente) devolve null, nunca Infinity/NaN. */
export function dividir(numerador: Decimal, denominador: Decimal | null): Decimal | null {
  if (denominador === null || denominador.lte(0)) return null;
  return numerador.div(denominador);
}

/** Valida que um número é finito; usado na entrada do motor. */
export function ehNumeroValido(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}
