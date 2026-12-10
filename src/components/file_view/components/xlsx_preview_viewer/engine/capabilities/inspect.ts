import { readWorkbookParts } from "../package/zip.js";
import { WorkbookFeaturePolicy } from "./registry.js";
import type { WorkbookCapabilities } from "./types.js";

export async function inspectSpreadsheetCapabilities(
  bytes: Uint8Array,
): Promise<WorkbookCapabilities> {
  const parts = await readWorkbookParts(Uint8Array.from(bytes));
  return new WorkbookFeaturePolicy(parts).capabilities;
}
