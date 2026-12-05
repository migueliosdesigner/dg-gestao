import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("buscarTodas", () => {
  it("junta as páginas de 1.000 até vir uma página incompleta", async () => {
    const { buscarTodas } = await import("./consultas");
    const linhas = Array.from({ length: 2345 }, (_, i) => i);
    const pedidos: [number, number][] = [];
    const todas = await buscarTodas(async (de, ate) => {
      pedidos.push([de, ate]);
      return { data: linhas.slice(de, ate + 1), error: null };
    }, "teste");
    expect(todas).toEqual(linhas);
    expect(pedidos).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("para na página vazia quando o total é múltiplo de 1.000 e repassa erros", async () => {
    const { buscarTodas } = await import("./consultas");
    let chamadas = 0;
    const todas = await buscarTodas(async (de) => {
      chamadas++;
      return { data: de < 1000 ? Array(1000).fill(1) : [], error: null };
    }, "teste");
    expect(todas).toHaveLength(1000);
    expect(chamadas).toBe(2);
    await expect(buscarTodas(async () => ({ data: null, error: { message: "falhou" } }), "pedidos")).rejects.toThrow("Erro ao carregar pedidos: falhou");
  });
});
