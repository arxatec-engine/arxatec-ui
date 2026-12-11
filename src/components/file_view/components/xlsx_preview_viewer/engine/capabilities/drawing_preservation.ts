import type { EngineState } from "../domain/state.js";
import type { WorkbookParts } from "../package/zip.js";
import { partText, setPartText } from "../package/zip.js";
import { XML_NS, readXml, writeXml, xmlElements } from "../package/xml.js";
import {
  addRelationship,
  contentType,
  readRelationships,
  relationshipTarget,
  sheetParts,
} from "../package/relationships.js";
import { cloneWorkbookElement, elementChildren } from "./workbook_xml.js";
import type { PreservedDrawing } from "./drawing_graph.js";
import { transformDrawingImage } from "./drawing_image.js";

export function restorePreservedDrawing(
  state: EngineState,
  output: WorkbookParts,
  source: PreservedDrawing,
): void {
  const sheet = state.sheets.find(
    (identity) => identity.originalPart === source.sheetPart,
  );
  if (!sheet) return;
  const sheetPart = sheetParts(output).get(sheet.name)!;
  const relationship = readRelationships(output, sheetPart).find(
    (link) => link.type === `${XML_NS.rel}/drawing` && !link.external,
  );
  const path = relationship
    ? relationshipTarget(sheetPart, relationship.target)
    : `xl/drawings/arxatec${sheet.nativeId}.xml`;
  const document = readXml(
    output.has(path)
      ? partText(output, path)
      : `<xdr:wsDr xmlns:xdr="${XML_NS.drawing}" xmlns:a="${XML_NS.art}" xmlns:r="${XML_NS.rel}"/>`,
  );
  const generatedPictures = elementChildren(document.documentElement!).filter(
    (anchor) => xmlElements(anchor, "pic").length,
  );
  const images = state.objects.images.filter(
    (image) => image.sheetId === sheet.id,
  );
  const restored = source.anchors.flatMap((anchor) => {
    const { node, kind, imageId } = anchor;
    const image = images.find((image) => image.id === imageId);
    if (kind === "picture" && !image) return [];
    const copied = cloneWorkbookElement(node, document);
    if (kind === "picture") {
      transformDrawingImage(state, anchor, image!, copied);
      const generated =
        generatedPictures[images.findIndex((image) => image.id === imageId)];
      if (!generated) throw new Error("SPREADSHEET_DRAWING_INVALID");
      const link = xmlElements(generated, "blip")[0]?.getAttributeNS(
        XML_NS.rel,
        "embed",
      );
      if (!link) throw new Error("SPREADSHEET_DRAWING_INVALID");
      xmlElements(copied, "blip")[0].setAttributeNS(
        XML_NS.rel,
        "r:embed",
        link,
      );
      generated.parentNode!.removeChild(generated);
    }
    return [copied];
  });
  const used = new Set(
    restored.flatMap((node) =>
      xmlElements(node, "cNvPr").map((item) => item.getAttribute("id")),
    ),
  );
  let next = 1;
  for (const node of xmlElements(document, "cNvPr")) {
    while (used.has(String(next))) next++;
    node.setAttribute("id", String(next));
    used.add(String(next++));
  }
  const first = document.documentElement!.firstChild;
  for (const node of restored)
    document.documentElement!.insertBefore(node, first);
  setPartText(output, path, writeXml(document));
  contentType(
    output,
    path,
    "application/vnd.openxmlformats-officedocument.drawing+xml",
  );
  if (!relationship) {
    const id = addRelationship(
      output,
      sheetPart,
      `${XML_NS.rel}/drawing`,
      `/${path}`,
    );
    const worksheet = readXml(partText(output, sheetPart));
    const node = worksheet.createElementNS(XML_NS.main, "drawing");
    node.setAttributeNS(XML_NS.rel, "r:id", id);
    worksheet.documentElement!.insertBefore(
      node,
      xmlElements(worksheet, "extLst")[0] ?? null,
    );
    setPartText(output, sheetPart, writeXml(worksheet));
  }
}
