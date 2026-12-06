import { afterEach, describe, expect, it, vi } from "vitest";
import { lerEnvSupabase, limparValorEnv } from "./env";

describe("variáveis do Supabase", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("limpa espaços, quebra de linha e aspas coladas junto", () => {
    expect(limparValorEnv('  "sb_publishable_abc"\n')).toBe("sb_publishable_abc");
    expect(limparValorEnv(undefined)).toBe("");
  });
  it("aceita URL com barra no fim e recusa URL inválida", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", " https://abc.supabase.co/ ");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "chave\n");
    expect(lerEnvSupabase()).toEqual({ url: "https://abc.supabase.co", chaveAnon: "chave" });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "abc.supabase.co");
    expect(lerEnvSupabase()).toBeNull();
  });
});

describe("diagnóstico das variáveis", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("diz qual variável falta ou está errada, sem mostrar a chave", async () => {
    const { diagnosticoEnvSupabase } = await import("./env");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    expect(diagnosticoEnvSupabase()).toEqual(["NEXT_PUBLIC_SUPABASE_URL não foi encontrada.", "NEXT_PUBLIC_SUPABASE_ANON_KEY (ou NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) não foi encontrada."]);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "abc.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_x");
    expect(diagnosticoEnvSupabase()[0]).toContain('começa com "abc.supa…"');
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    expect(diagnosticoEnvSupabase()).toEqual([]);
    // Nome novo do Supabase também vale.
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_y");
    expect(lerEnvSupabase()).toEqual({ url: "https://abc.supabase.co", chaveAnon: "sb_publishable_y" });
  });
});
