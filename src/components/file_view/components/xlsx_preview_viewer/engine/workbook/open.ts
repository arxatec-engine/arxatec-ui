import { z } from "zod";

import { WORKBOOK_PROTOCOL, WORKBOOK_LIMITS } from "../domain/limits.js";
import type { CalculationContext } from "../domain/types.js";
import type { EngineState } from "../domain/state.js";
import { assertEditableWorkbookParts } from "../package/features.js";
import { readWorkbookParts } from "../package/zip.js";
import { importPivotCache } from "../pivots/import_cache.js";
import { readWorkbookObjects } from "../package/import_objects.js";
import { restoreWorkbookMetadata } from "../package/metadata.js";
import { readWorkbookTheme } from "./appearance.js";
import { sheetIdentity } from "./identity.js";
import { SpreadsheetEngine } from "./engine.js";
import { workbookCellCount, workbookFormulaCount } from "./budget.js";
import { decodeBytes } from "./base64.js";
import { NativeWorkbook } from "./native.js";
import { externalWorkbookGraph } from "../capabilities/external_graph.js";
import { cachedExternalFormulaCells } from "../capabilities/external_calculation.js";
import { unsupportedWorkbookFeature } from "../capabilities/types.js";
import {
  assertWorkbookImageBudget,
  assertWorkbookImagePartsBudget,
} from "./media.js";

export async function openSpreadsheet(
  input: Uint8Array,
  options: { calculationContext?: CalculationContext } = {},
): Promise<SpreadsheetEngine> {
  const source = Uint8Array.from(input);
  const parts = await readWorkbookParts(source);
  assertWorkbookImagePartsBudget(parts);
  const features = assertEditableWorkbookParts(parts);
  const workbook = new NativeWorkbook();
  await workbook.xlsx.load(source.slice().buffer);
  const externalNames = new Set(
    externalWorkbookGraph(features.context).names.map((entry) =>
      entry.getAttribute("name")?.toLowerCase(),
    ),
  );
  workbook.definedNames.model = workbook.definedNames.model.filter(
    (entry) => !externalNames.has(entry.name.toLowerCase()),
  );
  const cellCount = workbookCellCount(workbook);
  const state: EngineState = {
    workbook,
    source,
    parts,
    features,
    cellCount,
    formulaCount: workbookFormulaCount(workbook),
    sheets: workbook.worksheets.map((sheet) => sheetIdentity(sheet)),
    objects: { images: [], charts: [], pivots: [] },
    media: new Map(),
    pivotRanges: new Map(),
    pivotReports: new Map(),
    pivotCaches: new Map(),
    revision: 0,
    transactions: [],
    receipts: new Map(),
    calculationPending: true,
    calculationContext: { timestamp: Date.now(), seed: 1, timeZone: "UTC" },
    structuralRevision: 0,
    dirtyCells: new Set(),
    viewChanges: new Set(),
    viewStructure: true,
    theme: readWorkbookTheme(workbook.model.themes),
  };
  if (!restoreWorkbookMetadata(state)) readWorkbookObjects(state);
  features.initialize(state);
  if (
    (state.objects.charts.length || state.objects.pivots.length) &&
    cachedExternalFormulaCells(state).size
  )
    throw unsupportedWorkbookFeature("external_calculation");
  assertWorkbookImageBudget(state);
  if (
    state.objects.pivots.reduce(
      (total, pivot) =>
        total +
        (pivot.source.endRow - pivot.source.startRow + 1) *
          (pivot.source.endColumn - pivot.source.startColumn + 1),
      0,
    ) > WORKBOOK_LIMITS.pivotSourceCells
  )
    throw new Error("SPREADSHEET_PIVOT_LIMIT");
  for (const [index, pivot] of state.objects.pivots.entries()) {
    const data = importPivotCache(state, pivot, index);
    if (data) state.pivotCaches.set(pivot.id, data);
  }
  if (options.calculationContext)
    state.calculationContext = options.calculationContext;
  return new SpreadsheetEngine(state);
}

export async function restoreSpreadsheet(
  bytes: Uint8Array,
): Promise<SpreadsheetEngine> {
  if (bytes.length > 64 * 1024 * 1024)
    throw new Error("SPREADSHEET_STATE_LIMIT");
  const schema = z
    .object({
      protocol: z.literal(WORKBOOK_PROTOCOL),
      source: z.string().max(30 * 1024 * 1024),
      transactions: z.array(z.unknown()).max(100_000),
      calculationContext: z.object({
        timestamp: z.number().finite(),
        seed: z.number().int(),
        timeZone: z.string().max(100),
      }),
      media: z
        .array(
          z.object({
            id: z.string().min(1).max(160),
            extension: z.enum(["png", "jpeg"]),
            bytes: z.string().max(7 * 1024 * 1024),
          }),
        )
        .max(100),
    })
    .strict();
  const snapshot = schema.parse(JSON.parse(new TextDecoder().decode(bytes)));
  const engine = await openSpreadsheet(decodeBytes(snapshot.source), {
    calculationContext: snapshot.calculationContext,
  });
  try {
    for (const media of snapshot.media)
      engine.addMedia({ ...media, bytes: decodeBytes(media.bytes) });
    const { parseWorkbookTransaction } =
      await import("../domain/validation.js");
    for (const transaction of snapshot.transactions)
      engine.apply(parseWorkbookTransaction(transaction));
    return engine;
  } catch (error) {
    engine.destroy();
    throw error;
  }
}
