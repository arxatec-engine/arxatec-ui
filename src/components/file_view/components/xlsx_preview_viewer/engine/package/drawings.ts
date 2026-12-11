import type { EngineState } from "../domain/state.js";
import type { WorkbookParts } from "./zip.js";
import { partText, setPartText } from "./zip.js";
import { addRelationship, contentType, sheetParts } from "./relationships.js";
import { readXml, writeXml, xmlElements, xmlText, XML_NS } from "./xml.js";
import { serializeChart } from "../charts/serialize.js";

function anchor(
  row: number,
  column: number,
  width: number,
  height: number,
  content: string,
  offsetX = 0,
  offsetY = 0,
): string {
  return `<xdr:oneCellAnchor><xdr:from><xdr:col>${column}</xdr:col><xdr:colOff>${Math.round(offsetX * 9525)}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${Math.round(offsetY * 9525)}</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(width * 9525)}" cy="${Math.round(height * 9525)}"/>${content}<xdr:clientData/></xdr:oneCellAnchor>`;
}

export function writeWorkbookDrawings(
  state: EngineState,
  parts: WorkbookParts,
): Map<string, string> {
  const mediaParts = new Map<string, string>();
  const targets = sheetParts(parts);
  for (const identity of state.sheets) {
    const images = state.objects.images.filter(
      (image) => image.sheetId === identity.id,
    );
    const charts = state.objects.charts.filter(
      (chart) => chart.sheetId === identity.id,
    );
    if (!images.length && !charts.length) continue;
    const path = `xl/drawings/arxatec${identity.nativeId}.xml`;
    const anchors: string[] = [];
    let index = 1;
    for (const image of images) {
      const media = state.media.get(image.mediaId);
      if (!media) throw new Error("SPREADSHEET_MEDIA_MISSING");
      let mediaPart = mediaParts.get(media.id);
      if (!mediaPart) {
        mediaPart = `xl/media/arxatec${mediaParts.size + 1}.${media.extension}`;
        mediaParts.set(media.id, mediaPart);
        parts.set(mediaPart, media.bytes);
        contentType(parts, mediaPart, `image/${media.extension}`);
      }
      const relationship = addRelationship(
        parts,
        path,
        `${XML_NS.rel}/image`,
        `../media/${mediaPart.slice(mediaPart.lastIndexOf("/") + 1)}`,
      );
      const crop = image.crop
        ? `<a:srcRect l="${Math.round(image.crop.left * 100000)}" t="${Math.round(image.crop.top * 100000)}" r="${Math.round(image.crop.right * 100000)}" b="${Math.round(image.crop.bottom * 100000)}"/>`
        : "";
      const picture = `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${index++}" name="${xmlText(image.id)}" descr="${xmlText(image.description)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="${relationship}"/>${crop}<a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(image.width * 9525)}" cy="${Math.round(image.height * 9525)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>`;
      anchors.push(
        anchor(
          identity.rows.indexOf(image.rowId),
          identity.columns.indexOf(image.columnId),
          image.width,
          image.height,
          picture,
          image.offsetX,
          image.offsetY,
        ),
      );
    }
    for (const chart of charts) {
      const chartPart = `xl/charts/arxatec${state.objects.charts.indexOf(chart) + 1}.xml`;
      setPartText(parts, chartPart, serializeChart(state, chart));
      contentType(
        parts,
        chartPart,
        "application/vnd.openxmlformats-officedocument.drawingml.chart+xml",
      );
      const relationship = addRelationship(
        parts,
        path,
        `${XML_NS.rel}/chart`,
        `../charts/${chartPart.slice(chartPart.lastIndexOf("/") + 1)}`,
      );
      const frame = `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${index++}" name="${xmlText(chart.title || chart.id)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${XML_NS.chart}"><c:chart xmlns:c="${XML_NS.chart}" r:id="${relationship}"/></a:graphicData></a:graphic></xdr:graphicFrame>`;
      anchors.push(
        anchor(
          identity.rows.indexOf(chart.rowId),
          identity.columns.indexOf(chart.columnId),
          chart.width,
          chart.height,
          frame,
        ),
      );
    }
    setPartText(
      parts,
      path,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="${XML_NS.drawing}" xmlns:a="${XML_NS.art}" xmlns:r="${XML_NS.rel}">${anchors.join("")}</xdr:wsDr>`,
    );
    contentType(
      parts,
      path,
      "application/vnd.openxmlformats-officedocument.drawing+xml",
    );
    const sheetPart = targets.get(identity.name)!;
    const relationship = addRelationship(
      parts,
      sheetPart,
      `${XML_NS.rel}/drawing`,
      `../drawings/${path.slice(path.lastIndexOf("/") + 1)}`,
    );
    const document = readXml(partText(parts, sheetPart));
    for (const drawing of xmlElements(document, "drawing"))
      drawing.parentNode?.removeChild(drawing);
    const drawing = document.createElementNS(XML_NS.main, "drawing");
    drawing.setAttributeNS(XML_NS.rel, "r:id", relationship);
    const extension = xmlElements(document, "extLst")[0];
    document.documentElement!.insertBefore(drawing, extension ?? null);
    setPartText(parts, sheetPart, writeXml(document));
  }
  return mediaParts;
}
