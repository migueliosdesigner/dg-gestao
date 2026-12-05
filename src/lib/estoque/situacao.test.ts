import { describe, expect, it } from "vitest";
import { piorSituacao, situacaoEstoque } from "./situacao";

describe("situação do estoque (regra da planilha)", () => {
  it.each([
    [0, 3, "sem_estoque"],
    [-2, 0, "sem_estoque"],
    [3, 3, "repor"],
    [1, 3, "repor"],
    [4, 3, "ok"],
    [1, 0, "ok"],
  ] as const)("saldo %d, mínimo %d → %s", (s, m, r) => expect(situacaoEstoque(s, m)).toBe(r));

  it("a pior variante define o produto", () => {
    expect(piorSituacao(["ok", "repor"])).toBe("repor");
    expect(piorSituacao(["ok", "sem_estoque", "repor"])).toBe("sem_estoque");
    expect(piorSituacao([])).toBe("ok");
  });
});
