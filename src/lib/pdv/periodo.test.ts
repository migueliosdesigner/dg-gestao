import { describe, expect, it } from "vitest";
import { inicioDoPeriodo } from "./periodo";

describe("inicioDoPeriodo", () => {
  // 05/12/2026 01:30 em Brasília = 04:30 UTC
  const agora = new Date("2026-12-05T04:30:00Z");
  it("conta no fuso de São Paulo", () => {
    expect(inicioDoPeriodo("hoje", agora)).toBe("2026-12-05T00:00:00-03:00");
    expect(inicioDoPeriodo("7d", agora)).toBe("2026-11-29T00:00:00-03:00");
    expect(inicioDoPeriodo("30d", agora)).toBe("2026-11-06T00:00:00-03:00");
    expect(inicioDoPeriodo("mes", agora)).toBe("2026-12-01T00:00:00-03:00");
    expect(inicioDoPeriodo("todos", agora)).toBeNull();
  });
  it("às 22h de 04/12 em Brasília (01h UTC de 05/12) ainda é dia 4", () => {
    expect(inicioDoPeriodo("hoje", new Date("2026-12-05T01:00:00Z"))).toBe("2026-12-04T00:00:00-03:00");
  });
});
