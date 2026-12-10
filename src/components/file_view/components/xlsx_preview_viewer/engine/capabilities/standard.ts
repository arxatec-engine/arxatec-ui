import { xmlElements } from "../package/xml.js";
import type { WorkbookFeatureProfile } from "./context.js";
import type { WorkbookFeatureCode } from "./types.js";

export const standardWorkbookFeatures: WorkbookFeatureProfile = {
  inspect(context) {
    const unsupported = new Set<WorkbookFeatureCode>();
    for (const name of context.parts.keys()) {
      if (/^xl\/tables\/[^/]+\.xml$/i.test(name))
        unsupported.add("structured_tables");
      if (/(?:slicer|timeline|model\/)/i.test(name)) unsupported.add("slicers");
      if (/vmlDrawing/i.test(name)) unsupported.add("legacy_drawings");
      if (/(?:vbaProject|activeX)/i.test(name)) unsupported.add("macros");
      if (/embeddings/i.test(name)) unsupported.add("embedded_objects");
      if (/(?:threadedComments|person\/)/i.test(name))
        unsupported.add("unsupported_feature");
      if (
        name !== "xl/workbook.xml" &&
        !/^xl\/worksheets\/[^/]+\.xml$/.test(name)
      )
        continue;
      const document = context.document(name);
      if (
        xmlElements(document, "workbookProtection").some((node) =>
          ["lockStructure", "lockWindows", "lockRevision"].some((key) =>
            /^(?:1|true)$/i.test(node.getAttribute(key) ?? ""),
          ),
        )
      )
        unsupported.add("protection");
      if (
        xmlElements(document, "sheetProtection").some(
          (node) =>
            /^(?:1|true)$/i.test(node.getAttribute("sheet") ?? "") ||
            node.hasAttribute("password") ||
            node.hasAttribute("hashValue"),
        )
      )
        unsupported.add("protection");
      if (
        ["filterColumn", "sortState"].some(
          (tag) => xmlElements(document, tag).length,
        )
      )
        unsupported.add("filter_criteria");
      if (
        ["oleObjects", "controls"].some(
          (tag) => xmlElements(document, tag).length,
        )
      )
        unsupported.add("embedded_objects");
    }
    return [...unsupported].map((code) => ({ code, support: "unsupported" }));
  },
};
