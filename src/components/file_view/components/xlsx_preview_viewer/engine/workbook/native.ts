import ExcelJS, {
  type WorkbookModel,
  type Worksheet,
  type WorksheetModel,
  type Style,
} from "exceljs";

function rowNumber(value: unknown): number {
  if (
    !value ||
    typeof value !== "object" ||
    !("number" in value) ||
    typeof value.number !== "number"
  )
    throw new Error("SPREADSHEET_WORKBOOK_INVALID");
  return value.number;
}

export function nativeWorksheetModel(sheet: Worksheet): WorksheetModel {
  const model = sheet.model;
  const value: unknown = Reflect.get(model, "rows");
  if (!Array.isArray(value)) throw new Error("SPREADSHEET_WORKBOOK_INVALID");
  const rows: unknown[] = value;
  const present = new Set(rows.map(rowNumber));
  for (let number = 1; number <= sheet.rowCount; number++) {
    const row = sheet.findRow(number);
    if (!row || present.has(number)) continue;
    const style: Partial<Style> = {
      font: row.font,
      alignment: row.alignment,
      border: row.border,
      fill: row.fill,
      numFmt: row.numFmt,
      protection: row.protection,
    };
    if (
      !row.hidden &&
      !row.outlineLevel &&
      !Object.values(style).some((value) => value !== undefined)
    )
      continue;
    rows.push({
      number,
      cells: [],
      min: 0,
      max: 0,
      height: row.height,
      style,
      hidden: row.hidden,
      outlineLevel: row.outlineLevel,
      collapsed: row.collapsed,
    });
  }
  rows.sort((left, right) => rowNumber(left) - rowNumber(right));
  return model;
}

export class NativeWorkbook extends ExcelJS.Workbook {
  constructor() {
    super();
    const accessor = Object.getOwnPropertyDescriptor(
      ExcelJS.Workbook.prototype,
      "model",
    );
    const read = accessor?.get,
      write = accessor?.set;
    if (!read || !write) throw new Error("SPREADSHEET_WORKBOOK_INVALID");
    Object.defineProperty(this, "model", {
      get: () => {
        const model: WorkbookModel = read.call(this);
        return Object.assign(model, {
          worksheets: this.worksheets.map(nativeWorksheetModel),
        });
      },
      set: (model: WorkbookModel) => write.call(this, model),
    });
  }
}
