import { describe, expect, it } from "vitest";
import { buscarAjuda, TOPICOS_AJUDA, topicoDaTela } from "./conteudo";

describe("central de ajuda", () => {
  it("tem os 13 temas pedidos, com ids únicos e links internos", () => {
    expect(TOPICOS_AJUDA).toHaveLength(13);
    expect(new Set(TOPICOS_AJUDA.map((t) => t.id)).size).toBe(13);
    for (const t of TOPICOS_AJUDA) {
      expect(t.link.href.startsWith("/")).toBe(true);
      expect(t.passos.length).toBeGreaterThan(0);
    }
  });

  it("busca sem acento e por palavra-chave", () => {
    expect(buscarAjuda("devolucao").map((t) => t.id)).toContain("trocas");
    expect(buscarAjuda("MAQUININHA").map((t) => t.id)).toContain("taxas");
    expect(buscarAjuda("")).toHaveLength(13);
    expect(buscarAjuda("xyzabc")).toHaveLength(0);
  });

  it("ajuda contextual pela tela", () => {
    expect(topicoDaTela("/pdv")).toBe("registrar-venda");
    expect(topicoDaTela("/pdv/pedidos/abc")).toBe("trocas");
    expect(topicoDaTela("/produtos/novo")).toBe("cadastrar-peca");
    expect(topicoDaTela("/ajuda")).toBeNull();
  });
});
