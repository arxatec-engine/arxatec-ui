import { z } from "zod";

import type { EngineState } from "../domain/state.js";
import { WORKBOOK_PROTOCOL } from "../domain/limits.js";
import {
  workbookObjectsSchema,
  workbookRangeSchema,
} from "../domain/validation.js";
import { buildPivotReport } from "../pivots/report.js";
import { persistedPivotReport } from "../pivots/persisted_report.js";
import { assertWorkbookMedia } from "../workbook/media.js";
import { partText, setPartText, type WorkbookParts } from "./zip.js";
import { readXml, xmlText } from "./xml.js";
import { addRelationship, contentType, sheetParts } from "./relationships.js";

const METADATA_PART = "customXml/arxatec-workbook.xml";
const identifier = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[\w:.-]+$/);
const axis = (limit: number) =>
  z
    .array(identifier)
    .min(1)
    .max(limit)
    .refine((items) => new Set(items).size === items.length);
const metadata = z
  .object({
    protocol: z.literal(WORKBOOK_PROTOCOL),
    sheets: z
      .array(
        z.object({
          id: identifier,
          name: z.string().min(1).max(31),
          rows: axis(20_000),
          columns: axis(512),
          nextRow: z.number().int().nonnegative(),
          nextColumn: z.number().int().nonnegative(),
        }),
      )
      .min(1)
      .max(50),
    objects: workbookObjectsSchema,
    pivotReports: z
      .array(
        z.tuple([
          identifier,
          z
            .object({
              rowKeys: z
                .array(
                  z
                    .array(
                      z.union([
                        z.string().max(32767),
                        z.number().finite(),
                        z.boolean(),
                        z.null(),
                      ]),
                    )
                    .max(32),
                )
                .max(20000),
              columnKeys: z
                .array(
                  z
                    .array(
                      z.union([
                        z.string().max(32767),
                        z.number().finite(),
                        z.boolean(),
                        z.null(),
                      ]),
                    )
                    .max(32),
                )
                .max(512),
            })
            .strict(),
        ]),
      )
      .max(100)
      .optional(),
    pivotRanges: z.array(z.tuple([identifier, workbookRangeSchema])).max(100),
    media: z
      .array(
        z.object({
          id: identifier,
          extension: z.enum(["png", "jpeg"]),
          part: z.string().regex(/^xl\/media\/[\w.-]+$/),
        }),
      )
      .max(100),
    calculationContext: z.object({
      timestamp: z.number().finite(),
      seed: z.number().int(),
      timeZone: z.string().max(100),
    }),
  })
  .strict();

export function restoreWorkbookMetadata(state: EngineState): boolean {
  const parts = sheetParts(state.parts);
  for (const identity of state.sheets)
    identity.originalPart = parts.get(identity.name);
  if (!state.parts.has(METADATA_PART)) return false;
  const root = readXml(partText(state.parts, METADATA_PART)).documentElement;
  const saved = metadata.parse(JSON.parse(root?.textContent ?? ""));
  if (
    saved.sheets.length !== state.sheets.length ||
    saved.sheets.some(
      (sheet) => !state.sheets.some((entry) => entry.name === sheet.name),
    )
  )
    return false;
  if (
    new Set(saved.sheets.map((sheet) => sheet.id)).size !== saved.sheets.length
  )
    throw new Error("SPREADSHEET_METADATA_INVALID");
  state.sheets = saved.sheets.map((identity) => ({
    ...state.sheets.find((sheet) => sheet.name === identity.name)!,
    ...identity,
  }));
  state.objects = saved.objects;
  state.pivotRanges = new Map(saved.pivotRanges);
  for (const descriptor of saved.media) {
    const bytes = state.parts.get(descriptor.part);
    if (!bytes) throw new Error("SPREADSHEET_MEDIA_MISSING");
    const media = { id: descriptor.id, extension: descriptor.extension, bytes };
    assertWorkbookMedia(media);
    state.media.set(media.id, media);
  }
  for (const [id, keys] of saved.pivotReports ?? []) {
    const pivot = state.objects.pivots.find((entry) => entry.id === id);
    if (!pivot) throw new Error("SPREADSHEET_METADATA_INVALID");
    const report = persistedPivotReport(
      state,
      pivot,
      buildPivotReport(state, pivot),
    );
    state.pivotReports.set(id, { ...report, ...keys });
  }
  state.calculationContext = saved.calculationContext;
  return true;
}

export function writeWorkbookMetadata(
  state: EngineState,
  parts: WorkbookParts,
  mediaParts: Map<string, string>,
): void {
  const value = {
    protocol: WORKBOOK_PROTOCOL,
    sheets: state.sheets.map(
      ({ id, name, rows, columns, nextRow, nextColumn }) => ({
        id,
        name,
        rows,
        columns,
        nextRow,
        nextColumn,
      }),
    ),
    objects: state.objects,
    pivotRanges: [...state.pivotRanges],
    pivotReports: [...state.pivotReports].map(
      ([id, { rowKeys, columnKeys }]) => [id, { rowKeys, columnKeys }],
    ),
    media: [...mediaParts].map(([id, part]) => ({
      id,
      part,
      extension: state.media.get(id)!.extension,
    })),
    calculationContext: state.calculationContext,
  };
  setPartText(
    parts,
    METADATA_PART,
    `<workbook xmlns="urn:arxatec:spreadsheet:1">${xmlText(JSON.stringify(value))}</workbook>`,
  );
  addRelationship(
    parts,
    "",
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml",
    METADATA_PART,
  );
  contentType(parts, METADATA_PART, "application/xml");
}
