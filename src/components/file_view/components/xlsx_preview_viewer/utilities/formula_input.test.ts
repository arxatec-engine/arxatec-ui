import { describe, expect, it } from "vitest";
import { spreadsheetFormulaInput } from "./formula_input";
describe("formula field presentation", () => {
  it("shows ordinary text without a synthetic escape", () => {
    expect(
      spreadsheetFormulaInput({
        value: "BOLETÍN DE PRENSA",
        text: "BOLETÍN DE PRENSA",
        style: {},
      }),
    ).toBe("BOLETÍN DE PRENSA");
  });
  it.each(["12", "TRUE", "2026-01-01", "=1+1", "'quoted"])(
    "keeps literal escape for %s",
    (value) => {
      expect(spreadsheetFormulaInput({ value, text: value, style: {} })).toBe(
        "'" + value,
      );
    },
  );
  it("retains a formula expression", () => {
    expect(
      spreadsheetFormulaInput({
        formula: "A1*2",
        value: 4,
        text: "4",
        style: {},
      }),
    ).toBe("=A1*2");
  });
});
