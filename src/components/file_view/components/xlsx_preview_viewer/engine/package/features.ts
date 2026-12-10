import { WorkbookFeaturePolicy } from "../capabilities/registry.js";
import type { WorkbookParts } from "./zip.js";

export function assertEditableWorkbookParts(
  parts: WorkbookParts,
): WorkbookFeaturePolicy {
  const policy = new WorkbookFeaturePolicy(parts);
  policy.assertEditable();
  return policy;
}
