import { describe, expect, it } from "vitest";
import { decimalNumberFormat } from "./number_format";
describe("decimal number controls", () => {
  it.each([
    [undefined, 1, "0.0"],
    ["General", 1, "0.0"],
    ["#,##0.00", 1, "#,##0.000"],
    ["0.00%", -1, "0.0%"],
    ['"S/ "#,##0.00', 1, '"S/ "#,##0.000'],
    ['"2026 "0.00', -1, '"2026 "0.0'],
    ["0.00;[Red]-0.00", -1, "0.0;[Red]-0.0"],
  ] as const)("preserves numeric format %s", (value, delta, expected) => {
    expect(decimalNumberFormat(value, delta)).toBe(expected);
  });
  it.each(["dd/mm/yyyy", "h:mm", "0.00E+00", '"literal"'])(
    "disables precision changes for %s",
    (format) => {
      expect(decimalNumberFormat(format, 1)).toBeNull();
    },
  );
});
