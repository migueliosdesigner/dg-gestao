import { expect, it } from "vitest";
import { descontoSemPrejuizo } from "./promocao";

it("desconto até o preço mínimo, arredondado para baixo", () => {
  // P = 299,00; mínimo = 215,00 → (29900 − 21500) × 100 ÷ 29900 = 28,09 → 28%; 29900 × 0,72 = 21528
  expect(descontoSemPrejuizo(29900, 21500)).toEqual({ percentual: 0.28, precoCentavos: 21528 });
});

it("sem folga (ou já abaixo do mínimo) não sugere promoção", () => {
  expect(descontoSemPrejuizo(10000, 9950)).toBeNull(); // 0,5%
  expect(descontoSemPrejuizo(10000, 12000)).toBeNull();
  expect(descontoSemPrejuizo(null, 5000)).toBeNull();
  expect(descontoSemPrejuizo(10000, null)).toBeNull();
});
