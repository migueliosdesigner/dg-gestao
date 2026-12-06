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
