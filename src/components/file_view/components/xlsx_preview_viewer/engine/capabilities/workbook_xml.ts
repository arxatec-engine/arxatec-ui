import type { WorkbookXml, WorkbookXmlElement } from "./context.js";

const XMLNS = "http://www.w3.org/2000/xmlns/";

export function isWorkbookElement(
  node: WorkbookXmlElement["parentNode"],
): node is WorkbookXmlElement {
  return node?.nodeType === 1;
}

export function elementChildren(
  node: WorkbookXml | WorkbookXmlElement,
): WorkbookXmlElement[] {
  return Array.from(node.childNodes).filter(
    (child): child is WorkbookXmlElement => child.nodeType === 1,
  );
}

export function cloneWorkbookElement(
  source: WorkbookXmlElement,
  target: WorkbookXml,
): WorkbookXmlElement {
  const copied = target.importNode(source, true);
  const bindings = new Map<string, string>();
  let ancestor: typeof source | null = source;
  while (ancestor) {
    for (const attribute of Array.from(ancestor.attributes))
      if (attribute.namespaceURI === XMLNS && !bindings.has(attribute.name))
        bindings.set(attribute.name, attribute.value);
    const parent: WorkbookXmlElement["parentNode"] = ancestor.parentNode;
    ancestor = isWorkbookElement(parent) ? parent : null;
  }
  for (const [name, uri] of bindings)
    if (!copied.hasAttribute(name)) copied.setAttributeNS(XMLNS, name, uri);
  return copied;
}

export function insertWorkbookElement(
  source: WorkbookXmlElement,
  copied: WorkbookXmlElement,
  target: WorkbookXml,
): void {
  let next = source.nextSibling;
  while (next) {
    if (next.nodeType === 1) {
      const following = elementChildren(target.documentElement!).find(
        (element) =>
          element.localName === next!.localName &&
          element.namespaceURI === next!.namespaceURI,
      );
      if (following) {
        target.documentElement!.insertBefore(copied, following);
        return;
      }
    }
    next = next.nextSibling;
  }
  target.documentElement!.appendChild(copied);
}
