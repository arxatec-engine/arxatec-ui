import { partText, setPartText } from "../package/zip.js";
import { readXml, writeXml, xmlElements } from "../package/xml.js";
import type { WorkbookFeatureProfile, WorkbookXmlElement } from "./context.js";
import {
  cloneWorkbookElement,
  elementChildren,
  insertWorkbookElement,
} from "./workbook_xml.js";

const MC = "http://schemas.openxmlformats.org/markup-compatibility/2006";
const X15 = "http://schemas.microsoft.com/office/spreadsheetml/2010/11/main";
const LOCATION = "http://schemas.microsoft.com/office/spreadsheetml/2010/11/ac";

function locationBlock(element: WorkbookXmlElement): boolean {
  if (
    element.namespaceURI !== MC ||
    element.parentNode?.localName !== "workbook"
  )
    return false;
  const branches = elementChildren(element);
  if (branches.length !== 1) return false;
  const branch = branches[0];
  if (branch.localName !== "Choice" || branch.namespaceURI !== MC) return false;
  const requires = (branch.getAttribute("Requires") ?? "")
    .split(/\s+/)
    .filter(Boolean);
  if (
    !requires.length ||
    requires.some(
      (prefix) =>
        ![X15, LOCATION].includes(branch.lookupNamespaceURI(prefix) ?? ""),
    )
  )
    return false;
  const content = elementChildren(branch);
  if (content.length !== 1) return false;
  const path = content[0];
  return (
    path.localName === "absPath" &&
    path.namespaceURI === LOCATION &&
    path.hasAttribute("url") &&
    !elementChildren(path).length &&
    Array.from(path.attributes).every(
      (attribute) =>
        attribute.name === "url" ||
        attribute.namespaceURI === "http://www.w3.org/2000/xmlns/",
    )
  );
}

export const workbookLocationProfile: WorkbookFeatureProfile = {
  inspect(context) {
    let known = false;
    let unknown = false;
    for (const name of context.parts.keys()) {
      if (
        name !== "xl/workbook.xml" &&
        !/^xl\/worksheets\/[^/]+\.xml$/.test(name)
      )
        continue;
      for (const block of xmlElements(
        context.document(name),
        "AlternateContent",
      )) {
        if (name === "xl/workbook.xml" && locationBlock(block)) known = true;
        else unknown = true;
      }
    }
    return [
      ...(known
        ? [{ code: "workbook_location", support: "preserved" } as const]
        : []),
      ...(unknown
        ? [{ code: "markup_compatibility", support: "unsupported" } as const]
        : []),
    ];
  },
  preserve(context, _state, output) {
    const original = context.workbook;
    const generated = readXml(partText(output, "xl/workbook.xml"));
    for (const block of xmlElements(original, "AlternateContent")) {
      if (!locationBlock(block)) continue;
      insertWorkbookElement(
        block,
        cloneWorkbookElement(block, generated),
        generated,
      );
    }
    setPartText(output, "xl/workbook.xml", writeXml(generated));
  },
};
