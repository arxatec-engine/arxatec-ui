import { z } from "zod";

import { WORKBOOK_LIMITS } from "./limits.js";
import type { WorkbookTransaction } from "./operations.js";

const id = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[\w:.-]+$/);
const sheetId = id.max(100);
const index = z.number().int().nonnegative();
const input = z.string().max(WORKBOOK_LIMITS.inputLength);
const name = z
  .string()
  .min(1)
  .max(31)
  .refine((value) => !/[\\/*?:[\]]|^'|'$/.test(value));
const address = z.object({ sheetId, rowId: id, columnId: id }).strict();
export const workbookRangeSchema = z
  .object({
    sheetId,
    anchor: z
      .object({
        startRowId: id,
        endRowId: id,
        startColumnId: id,
        endColumnId: id,
      })
      .strict()
      .optional(),
    startRow: index.max(WORKBOOK_LIMITS.rows - 1),
    endRow: index.max(WORKBOOK_LIMITS.rows - 1),
    startColumn: index.max(WORKBOOK_LIMITS.columns - 1),
    endColumn: index.max(WORKBOOK_LIMITS.columns - 1),
  })
  .strict()
  .refine(
    (value) =>
      value.startRow <= value.endRow && value.startColumn <= value.endColumn,
  );
const range = workbookRangeSchema;
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const format = z
  .object({
    fontName: z.string().trim().min(1).max(100).optional(),
    fontSize: z.number().min(6).max(96).optional(),
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    underline: z.boolean().optional(),
    strike: z.boolean().optional(),
    color: color.optional(),
    fill: color.optional(),
    horizontal: z.enum(["left", "center", "right", "justify"]).optional(),
    vertical: z.enum(["top", "middle", "bottom"]).optional(),
    wrap: z.boolean().optional(),
    indent: index.max(20).optional(),
    numberFormat: z.string().min(1).max(128).optional(),
    border: z
      .enum(["none", "thin", "medium", "thick", "dotted", "dashed", "double"])
      .optional(),
    borderColor: color.optional(),
  })
  .strict();
const anchor = {
  id,
  sheetId,
  rowId: id,
  columnId: id,
  width: z.number().min(1).max(4096),
  height: z.number().min(1).max(4096),
};
const image = z
  .object({
    ...anchor,
    mediaId: id,
    description: z.string().max(1000),
    offsetX: z.number().finite().min(-1_000_000).max(1_000_000).optional(),
    offsetY: z.number().finite().min(-1_000_000).max(1_000_000).optional(),
    crop: z
      .object({
        left: z.number().min(0).max(1),
        top: z.number().min(0).max(1),
        right: z.number().min(0).max(1),
        bottom: z.number().min(0).max(1),
      })
      .strict()
      .refine(
        (value) =>
          value.left + value.right <= 0.99 && value.top + value.bottom <= 0.99,
      )
      .optional(),
  })
  .strict();
const chart = z
  .object({
    ...anchor,
    title: z.string().max(255),
    type: z.enum(["column", "bar", "line", "pie", "area", "scatter"]),
    source: range,
    headers: z.boolean(),
    originalPart: z.string().max(255).optional(),
  })
  .strict();
const field = index.max(WORKBOOK_LIMITS.columns - 1);
const pivot = z
  .object({
    fieldIds: z.array(id).min(1).max(512).optional(),
    id,
    name,
    source: range,
    target: address,
    rows: z.array(field).max(32),
    columns: z.array(field).max(32),
    values: z
      .array(
        z
          .object({
            field,
            name: z.string().min(1).max(100),
            aggregation: z.enum(["sum", "count", "average", "min", "max"]),
          })
          .strict(),
      )
      .min(1)
      .max(32),
    filters: z
      .array(
        z
          .object({
            field,
            values: z
              .array(
                z.union([
                  z.string().max(WORKBOOK_LIMITS.inputLength),
                  z.number().finite(),
                  z.boolean(),
                  z.null(),
                ]),
              )
              .max(1000),
          })
          .strict(),
      )
      .max(32),
    originalPart: z.string().max(255).optional(),
  })
  .strict();
export const workbookObjectsSchema = z
  .object({
    images: z.array(image).max(WORKBOOK_LIMITS.objects),
    charts: z.array(chart).max(WORKBOOK_LIMITS.objects),
    pivots: z.array(pivot).max(WORKBOOK_LIMITS.objects),
  })
  .strict();
const formulaReferences = z
  .array(
    z
      .object({
        start: index.max(32767),
        token: z.string().min(1).max(1000),
        range,
      })
      .strict(),
  )
  .max(1000);
const axis = z.enum(["row", "column"]);
const operations = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("cell"),
      address,
      input,
      references: formulaReferences.optional(),
    })
    .strict(),
  z.object({ kind: z.literal("clear"), range }).strict(),
  z.object({ kind: z.literal("format"), range, format }).strict(),
  z
    .object({
      kind: z.literal("paste"),
      address,
      values: z.array(z.array(input).min(1).max(512)).min(1).max(20_000),
      rowIds: z.array(id).min(1).max(20000).optional(),
      columnIds: z.array(id).min(1).max(512).optional(),
      references: z
        .array(z.array(formulaReferences.nullable()).max(512))
        .max(20000)
        .optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("sheet_add"),
      sheetId,
      name,
      afterId: id.optional(),
    })
    .strict(),
  z.object({ kind: z.literal("sheet_rename"), sheetId, name }).strict(),
  z
    .object({
      kind: z.literal("sheet_visibility"),
      sheetId,
      state: z.enum(["visible", "hidden", "veryHidden"]),
    })
    .strict(),
  z.object({ kind: z.literal("sheet_remove"), sheetId }).strict(),
  z
    .object({ kind: z.literal("sheet_move"), sheetId, afterId: id.nullable() })
    .strict(),
  z
    .object({
      kind: z.literal("sheet_duplicate"),
      sheetId,
      newId: sheetId,
      name,
    })
    .strict(),
  z
    .object({
      kind: z.literal("axis_insert"),
      sheetId,
      axis,
      beforeId: id.nullable(),
      ids: z.array(id).min(1).max(1000),
    })
    .strict(),
  z
    .object({
      kind: z.literal("axis_remove"),
      sheetId,
      axis,
      ids: z.array(id).min(1).max(1000),
    })
    .strict(),
  z
    .object({
      kind: z.literal("dimension"),
      sheetId,
      axis,
      id,
      size: z.number().min(12).max(1200),
    })
    .strict(),
  z.object({ kind: z.literal("merge"), range, merge: z.boolean() }).strict(),
  z
    .object({
      kind: z.literal("hyperlink"),
      address,
      url: z.string().max(2048).nullable(),
      text: input.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("image_set"),
      image,
      requireExisting: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("image_remove"),
      id,
      requireExisting: z.literal(true).optional(),
    })
    .strict(),
  z.object({ kind: z.literal("chart_set"), chart }).strict(),
  z.object({ kind: z.literal("chart_remove"), id }).strict(),
  z.object({ kind: z.literal("pivot_set"), pivot }).strict(),
  z.object({ kind: z.literal("pivot_remove"), id }).strict(),
  z.object({ kind: z.literal("pivot_refresh"), id }).strict(),
  z
    .object({
      kind: z.literal("freeze"),
      sheetId,
      rows: index.max(20_000),
      columns: index.max(512),
      rowId: id.optional(),
      columnId: id.optional(),
    })
    .strict(),
  z.object({ kind: z.literal("filter"), range, enabled: z.boolean() }).strict(),
  z
    .object({
      kind: z.literal("sort"),
      range,
      column: field,
      columnId: id.optional(),
      direction: z.enum(["asc", "desc"]),
    })
    .strict(),
]);

const transaction = z
  .object({
    id,
    operations: z
      .array(operations)
      .min(1)
      .max(WORKBOOK_LIMITS.transactionOperations),
    calculationContext: z
      .object({
        timestamp: z.number().finite().min(0).max(8.64e15),
        seed: z.number().int(),
        timeZone: z.string().min(1).max(100),
      })
      .strict()
      .optional(),
  })
  .strict();

export function parseWorkbookTransaction(value: unknown): WorkbookTransaction {
  const parsed = transaction.parse(value);
  let cells = 0;
  for (const operation of parsed.operations) {
    if (operation.kind === "paste")
      cells +=
        operation.values.length *
        Math.max(...operation.values.map((row) => row.length));
    else if ("range" in operation)
      cells +=
        (operation.range.endRow - operation.range.startRow + 1) *
        (operation.range.endColumn - operation.range.startColumn + 1);
    else if (operation.kind === "cell" || operation.kind === "hyperlink")
      cells++;
    if (cells > WORKBOOK_LIMITS.cells)
      throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
  }
  return parsed;
}
