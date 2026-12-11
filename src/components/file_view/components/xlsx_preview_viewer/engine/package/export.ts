import { NativeWorkbook, nativeWorksheetModel } from "../workbook/native.js";

import type { EngineState } from "../domain/state.js";
import {
  readWorkbookParts,
  writeWorkbookParts,
  partText,
  setPartText,
} from "./zip.js";
import { readXml, writeXml, xmlElements } from "./xml.js";
import { writeWorkbookDrawings } from "./drawings.js";
import { writeWorkbookPivots } from "./pivots.js";
import { writeWorkbookMetadata } from "./metadata.js";
import { preserveWorkbookParts } from "./preserve.js";

export async function exportWorkbook(
  state: EngineState,
): Promise<Uint8Array<ArrayBuffer>> {
  state = {
    ...state,
    sheets: structuredClone(state.sheets),
    objects: structuredClone(state.objects),
    media: new Map(state.media),
    pivotReports: new Map(state.pivotReports),
    pivotCaches: new Map(state.pivotCaches),
    pivotRanges: structuredClone(state.pivotRanges),
    calculationContext: { ...state.calculationContext },
  };
  const workbook = new NativeWorkbook();
  workbook.model = { ...structuredClone(state.workbook.model), media: [] };
  for (const sheet of workbook.worksheets) {
    const model = nativeWorksheetModel(sheet);
    model.media = [];
    sheet.model = model;
  }
  state.workbook = workbook;
  if (state.features.capabilities.calculation === "local")
    workbook.calcProperties.fullCalcOnLoad = true;
  const parts = await readWorkbookParts(
    Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer())),
  );
  preserveWorkbookParts(state, parts);
  const document = readXml(partText(parts, "xl/workbook.xml"));
  const sheets = xmlElements(document, "sheets")[0];
  const entries = xmlElements(document, "sheet");
  for (const identity of state.sheets) {
    const entry = entries.find(
      (sheet) => sheet.getAttribute("name") === identity.name,
    );
    if (entry) sheets.appendChild(entry);
  }
  setPartText(parts, "xl/workbook.xml", writeXml(document));
  const media = writeWorkbookDrawings(state, parts);
  writeWorkbookPivots(state, parts);
  state.features.finalize(state, parts);
  writeWorkbookMetadata(state, parts, media);
  return writeWorkbookParts(parts);
}
