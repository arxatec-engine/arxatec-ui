import type { EngineState } from "../domain/state.js";
import type { WorkbookChart } from "../domain/types.js";
import { cellName, XML_NS, xmlText } from "../package/xml.js";
import { rangeReference } from "../package/range.js";
import { resolveSheet } from "../workbook/identity.js";
import { readCell } from "../workbook/cell.js";

function cache(values: (string | number | null)[], numeric: boolean): string {
  return `<c:${numeric ? "numCache" : "strCache"}>${numeric ? "<c:formatCode>General</c:formatCode>" : ""}<c:ptCount val="${values.length}"/>${values.map((value, index) => (value === null ? "" : `<c:pt idx="${index}"><c:v>${xmlText(String(value))}</c:v></c:pt>`)).join("")}</c:${numeric ? "numCache" : "strCache"}>`;
}

function series(state: EngineState, chart: WorkbookChart): string {
  const { sheet, identity } = resolveSheet(
    state.workbook,
    state.sheets,
    chart.source.sheetId,
  );
  const start = chart.source.startRow + (chart.headers ? 1 : 0);
  const categories: (string | number | null)[] = [];
  for (let row = start; row <= chart.source.endRow; row++) {
    const cell = readCell(sheet.getCell(row + 1, chart.source.startColumn + 1));
    categories.push(
      chart.type === "scatter"
        ? typeof cell.value === "number" && Number.isFinite(cell.value)
          ? cell.value
          : null
        : cell.text,
    );
  }
  const categoryRef = rangeReference(
    state,
    { ...chart.source, startRow: start, endColumn: chart.source.startColumn },
    true,
  );
  const prefix = `'${identity.name.replace(/'/g, "''")}'!`;
  const result: string[] = [];
  for (
    let column = chart.source.startColumn + 1;
    column <= chart.source.endColumn;
    column++
  ) {
    const values: (number | null)[] = [];
    for (let row = start; row <= chart.source.endRow; row++) {
      const value = readCell(sheet.getCell(row + 1, column + 1)).value;
      values.push(
        typeof value === "number" && Number.isFinite(value) ? value : null,
      );
    }
    const title = chart.headers
      ? sheet.getCell(chart.source.startRow + 1, column + 1).text
      : `Series ${column - chart.source.startColumn}`;
    const titleXml = chart.headers
      ? `<c:strRef><c:f>${xmlText(prefix + cellName(chart.source.startRow, column))}</c:f>${cache([title], false)}</c:strRef>`
      : `<c:v>${xmlText(title)}</c:v>`;
    const reference = rangeReference(
      state,
      {
        ...chart.source,
        startRow: start,
        startColumn: column,
        endColumn: column,
      },
      true,
    );
    const index = column - chart.source.startColumn - 1;
    result.push(
      `<c:ser><c:idx val="${index}"/><c:order val="${index}"/><c:tx>${titleXml}</c:tx>${chart.type === "scatter" ? `<c:xVal><c:numRef><c:f>${xmlText(categoryRef)}</c:f>${cache(categories, true)}</c:numRef></c:xVal>` : `<c:cat><c:strRef><c:f>${xmlText(categoryRef)}</c:f>${cache(categories, false)}</c:strRef></c:cat>`}<c:${chart.type === "scatter" ? "yVal" : "val"}><c:numRef><c:f>${xmlText(reference)}</c:f>${cache(values, true)}</c:numRef></c:${chart.type === "scatter" ? "yVal" : "val"}></c:ser>`,
    );
  }
  return result.join("");
}

function axis(
  id: number,
  cross: number,
  numeric: boolean,
  position: string,
): string {
  const tag = numeric ? "valAx" : "catAx";
  return `<c:${tag}><c:axId val="${id}"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${position}"/>${numeric ? '<c:majorGridlines/><c:numFmt formatCode="General" sourceLinked="1"/>' : ""}<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="${cross}"/><c:crosses val="autoZero"/>${numeric ? '<c:crossBetween val="between"/>' : '<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/>'}</c:${tag}>`;
}

export function serializeChart(
  state: EngineState,
  chart: WorkbookChart,
): string {
  const tag =
    chart.type === "column" || chart.type === "bar"
      ? "barChart"
      : `${chart.type}Chart`;
  const options =
    tag === "barChart"
      ? `<c:barDir val="${chart.type === "bar" ? "bar" : "col"}"/><c:grouping val="clustered"/>`
      : chart.type === "line" || chart.type === "area"
        ? '<c:grouping val="standard"/>'
        : chart.type === "scatter"
          ? '<c:scatterStyle val="lineMarker"/>'
          : "";
  const axes =
    chart.type === "pie" ? "" : '<c:axId val="100"/><c:axId val="200"/>';
  const definitions =
    chart.type === "pie"
      ? ""
      : axis(
          100,
          200,
          chart.type === "scatter",
          chart.type === "bar" ? "l" : "b",
        ) + axis(200, 100, true, chart.type === "bar" ? "b" : "l");
  const title = chart.title
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>${xmlText(chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:layout/><c:overlay val="0"/></c:title>`
    : '<c:autoTitleDeleted val="1"/>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="${XML_NS.chart}" xmlns:a="${XML_NS.art}" xmlns:r="${XML_NS.rel}"><c:date1904 val="${state.workbook.properties.date1904 ? 1 : 0}"/><c:lang val="en-US"/><c:chart>${title}<c:plotArea><c:layout/><c:${tag}>${options}${series(state, chart)}${axes}</c:${tag}>${definitions}</c:plotArea><c:legend><c:legendPos val="r"/><c:layout/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}
