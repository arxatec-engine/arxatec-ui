import type { WorkbookTransaction } from "../../engine/domain/operations.js";
import { parseWorkbookTransaction as parseTransaction } from "../../engine/domain/validation.js";

export function parseWorkbookTransaction(value: unknown): WorkbookTransaction {
  return parseTransaction(value);
}
