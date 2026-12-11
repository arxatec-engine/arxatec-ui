import { z } from "zod";

export const WORKBOOK_FEATURE_CODES = [
  "workbook_location",
  "external_workbook_links",
  "external_calculation",
  "external_scoped_names",
  "markup_compatibility",
  "structured_tables",
  "protection",
  "filter_criteria",
  "legacy_drawings",
  "drawing_shapes",
  "embedded_objects",
  "macros",
  "slicers",
  "external_data_source",
  "worksheet_extensions",
  "unsupported_feature",
] as const;

export const workbookFeatureCodeSchema = z.enum(WORKBOOK_FEATURE_CODES);

export type WorkbookFeatureCode = (typeof WORKBOOK_FEATURE_CODES)[number];

export const workbookCapabilitiesSchema = z
  .object({
    editable: z.boolean(),
    calculation: z.enum(["local", "cached_external"]),
    features: z
      .array(
        z
          .object({
            code: workbookFeatureCodeSchema,
            support: z.enum(["preserved", "unsupported"]),
          })
          .strict(),
      )
      .max(32),
  })
  .strict();

export interface WorkbookCapabilities {
  editable: boolean;
  calculation: "local" | "cached_external";
  features: {
    code: WorkbookFeatureCode;
    support: "preserved" | "unsupported";
  }[];
}

export function parseWorkbookCapabilities(
  value: unknown,
): WorkbookCapabilities {
  return workbookCapabilitiesSchema.parse(value);
}
export type WorkbookFeature = WorkbookCapabilities["features"][number];

export class SpreadsheetFeatureError extends Error {
  readonly code = "SPREADSHEET_FEATURE_UNSUPPORTED";
  readonly capabilities: WorkbookCapabilities;

  constructor(capabilities: WorkbookCapabilities) {
    super("SPREADSHEET_FEATURE_UNSUPPORTED");
    this.name = "SpreadsheetFeatureError";
    this.capabilities = capabilities;
  }
}

export function unsupportedWorkbookFeature(
  code: WorkbookFeatureCode,
): SpreadsheetFeatureError {
  return new SpreadsheetFeatureError({
    editable: false,
    calculation: "local",
    features: [{ code, support: "unsupported" }],
  });
}

export function spreadsheetFeatureFailure(
  error: unknown,
): WorkbookCapabilities | undefined {
  if (
    !error ||
    typeof error !== "object" ||
    !("code" in error) ||
    error.code !== "SPREADSHEET_FEATURE_UNSUPPORTED" ||
    !("capabilities" in error)
  )
    return;
  const parsed = workbookCapabilitiesSchema.safeParse(error.capabilities);
  return parsed.success ? parsed.data : undefined;
}
