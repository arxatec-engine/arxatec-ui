import type { Element } from "@xmldom/xmldom";

import type { EngineState } from "../domain/state.js";
import type { WorkbookChart } from "../domain/types.js";
import { partText } from "./zip.js";
import { readXml, xmlElements } from "./xml.js";
import { parseRangeReference } from "./range.js";

export function importChart(
  state: EngineState,
  part: string,
  anchor: {
    sheetId: string;
    rowId: string;
    columnId: string;
    width: number;
    height: number;
  },
): WorkbookChart {
  const document = readXml(partText(state.parts, part));
  const type = [
    "barChart",
    "lineChart",
    "pieChart",
    "areaChart",
    "scatterChart",
  ].find((name) => xmlElements(document, name).length);
  if (!type) throw new Error("SPREADSHEET_CHART_UNSUPPORTED");
  if (
    ["barChart", "lineChart", "pieChart", "areaChart", "scatterChart"].reduce(
      (total, name) => total + xmlElements(document, name).length,
      0,
    ) !== 1
  )
    throw new Error("SPREADSHEET_CHART_UNSUPPORTED");
  const chart = xmlElements(document, type)[0];
  const grouping = xmlElements(chart, "grouping")[0]?.getAttribute("val");
  if (grouping && !["standard", "clustered"].includes(grouping))
    throw new Error("SPREADSHEET_CHART_UNSUPPORTED");
  const series = xmlElements(chart, "ser");
  const first = series[0];
  if (!first) throw new Error("SPREADSHEET_CHART_UNSUPPORTED");
  const formula = (root: Element | undefined, name: string) =>
    root && xmlElements(root, name)[0]
      ? xmlElements(xmlElements(root, name)[0], "f")[0]?.textContent
      : undefined;
  const categories = formula(first, type === "scatterChart" ? "xVal" : "cat");
  const values = series.map((entry) =>
    formula(entry, type === "scatterChart" ? "yVal" : "val"),
  );
  if (!categories || values.some((value) => !value))
    throw new Error("SPREADSHEET_CHART_UNSUPPORTED");
  const source = parseRangeReference(state, categories);
  const ranges = values.map((value) => parseRangeReference(state, value!));
  if (
    source.startColumn !== source.endColumn ||
    ranges.some(
      (range, index) =>
        range.sheetId !== source.sheetId ||
        range.startRow !== source.startRow ||
        range.endRow !== source.endRow ||
        range.startColumn !== source.startColumn + index + 1 ||
        range.endColumn !== range.startColumn,
    )
  )
    throw new Error("SPREADSHEET_CHART_UNSUPPORTED");
  const titleNode = xmlElements(document, "title")[0];
  const title = titleNode
    ? xmlElements(titleNode, "t")
        .map((node) => node.textContent)
        .join("")
    : "";
  const header = formula(first, "tx");
  const headers = Boolean(
    header &&
    parseRangeReference(state, header).startRow === source.startRow - 1,
  );
  source.startRow -= headers ? 1 : 0;
  source.endColumn = Math.max(
    source.endColumn,
    ...ranges.map((range) => range.endColumn),
  );
  return {
    id: `chart:${part.replace(/\//g, ":")}`,
    title,
    source,
    headers,
    ...anchor,
    type:
      type === "barChart"
        ? xmlElements(chart, "barDir")[0]?.getAttribute("val") === "bar"
          ? "bar"
          : "column"
        : type === "lineChart"
          ? "line"
          : type === "pieChart"
            ? "pie"
            : type === "areaChart"
              ? "area"
              : "scatter",
    originalPart: part,
  };
}
