import type { EngineState } from "../domain/state.js";
import type { WorkbookOperation } from "../domain/operations.js";
import type { WorkbookParts } from "../package/zip.js";
import {
  WorkbookPackageContext,
  type WorkbookFeatureProfile,
} from "./context.js";
import { SpreadsheetFeatureError, type WorkbookCapabilities } from "./types.js";
import { workbookLocationProfile } from "./location.js";
import { externalWorkbookProfile } from "./external.js";
import { drawingShapeProfile } from "./drawing_shapes.js";
import { standardWorkbookFeatures } from "./standard.js";

const profiles: readonly WorkbookFeatureProfile[] = [
  standardWorkbookFeatures,
  workbookLocationProfile,
  externalWorkbookProfile,
  drawingShapeProfile,
];

export class WorkbookFeaturePolicy {
  readonly context: WorkbookPackageContext;
  readonly capabilities: WorkbookCapabilities;

  constructor(parts: WorkbookParts) {
    this.context = new WorkbookPackageContext(parts);
    const features = profiles.flatMap((profile) =>
      profile.inspect(this.context),
    );
    this.capabilities = {
      editable: features.every((feature) => feature.support !== "unsupported"),
      calculation: features.some(
        (feature) => feature.code === "external_workbook_links",
      )
        ? "cached_external"
        : "local",
      features,
    };
  }

  initialize(state: EngineState): void {
    for (const profile of profiles) profile.initialize?.(this.context, state);
  }

  finalize(state: EngineState, output: WorkbookParts): void {
    for (const profile of profiles)
      profile.finalize?.(this.context, state, output);
  }

  assertEditable(): void {
    if (!this.capabilities.editable)
      throw new SpreadsheetFeatureError(this.capabilities);
  }

  assertOperations(state: EngineState, operations: WorkbookOperation[]): void {
    this.assertEditable();
    for (const profile of profiles)
      profile.assertOperations?.(this.context, state, operations);
  }

  preserve(state: EngineState, output: WorkbookParts): void {
    for (const profile of profiles)
      profile.preserve?.(this.context, state, output);
  }
}
