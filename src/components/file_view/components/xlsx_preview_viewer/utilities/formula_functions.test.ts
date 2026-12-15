import { describe, expect, it } from "vitest";
import {
  completeSpreadsheetFunction,
  spreadsheetCircularReference,
} from "./formula_functions";

describe("formula assistance without changing literal or external references", () => {
  it.each([
    ["=SUM(A1:A3)", true],
    ["='Other'!A2", false],
    ['="[1]x"&"A2"', false],
    ['="[1]x"&A2', true],
    ["=SUM([1]Data!A2)", false],
    ["=SUM([1]Data!A2,A2)", true],
    ["=SUM('[1]Data'!A2)", false],
    ['="A2 says ""hello"""', false],
  ] as const)("checks the local result cell in %s", (input, circular) => {
    expect(spreadsheetCircularReference(input, { name: "Data" }, 1, 0)).toBe(
      circular,
    );
  });
  it("completes a common function only in its operand position", () => {
    expect(completeSpreadsheetFunction("=SUM", 4)).toBe("=SUM(");
    expect(completeSpreadsheetFunction('="SUM"', 6)).toBeNull();
    expect(completeSpreadsheetFunction("SUM", 3)).toBeNull();
    expect(completeSpreadsheetFunction("=SUM(A1)", 8)).toBeNull();
  });
});
