import type { WorkbookParts } from "./zip.js";
import { partText } from "./zip.js";
import { readXml, xmlElements } from "./xml.js";

export function assertEditableWorkbookParts(parts: WorkbookParts): void {
  for (const name of parts.keys()) {
    if (/^xl\/tables\/[^/]+\.xml$/i.test(name))
      throw new Error("SPREADSHEET_FEATURE_UNSUPPORTED");
    if (
      /(?:slicer|timeline|vmlDrawing|threadedComments|person\/|model\/)/i.test(
        name,
      )
    )
      throw new Error("SPREADSHEET_FEATURE_UNSUPPORTED");
    if (
      name !== "xl/workbook.xml" &&
      !/^xl\/worksheets\/[^/]+\.xml$/.test(name)
    )
      continue;
    const document = readXml(partText(parts, name));
    const protectedBook = xmlElements(document, "workbookProtection").some(
      (node) =>
        ["lockStructure", "lockWindows", "lockRevision"].some((key) =>
          /^(?:1|true)$/i.test(node.getAttribute(key) ?? ""),
        ),
    );
    const protectedSheet = xmlElements(document, "sheetProtection").some(
      (node) =>
        /^(?:1|true)$/i.test(node.getAttribute("sheet") ?? "") ||
        node.hasAttribute("password") ||
        node.hasAttribute("hashValue"),
    );
    if (
      protectedBook ||
      protectedSheet ||
      [
        "oleObjects",
        "controls",
        "AlternateContent",
        "filterColumn",
        "sortState",
      ].some((tag) => xmlElements(document, tag).length)
    )
      throw new Error("SPREADSHEET_FEATURE_UNSUPPORTED");
  }
}
