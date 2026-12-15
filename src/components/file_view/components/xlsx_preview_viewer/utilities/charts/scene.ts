import type { SpreadsheetWorkbook } from "../../types";
import type { WorkbookChart } from "../../engine/domain/types.js";

const colors = [
  "#4472c4",
  "#ed7d31",
  "#a5a5a5",
  "#ffc000",
  "#5b9bd5",
  "#70ad47",
  "#8064a2",
  "#c0504d",
];
export function spreadsheetChartScene(
  chart: WorkbookChart,
  workbook: SpreadsheetWorkbook,
) {
  const sheet = workbook.sheets.find(
    (sheet) => sheet.id === chart.source.sheetId,
  );
  const { startRow, endRow, startColumn, endColumn } = chart.source;
  const first = startRow + Number(chart.headers);
  const labels = Array.from(
    { length: Math.max(0, endRow - first + 1) },
    (_, index) => sheet?.cells[`${first + index}:${startColumn}`]?.text ?? "",
  );
  const series = Array.from({ length: endColumn - startColumn }, (_, index) => {
    const column = startColumn + index + 1;
    return {
      name: chart.headers
        ? sheet?.cells[`${startRow}:${column}`]?.text || `Series ${index + 1}`
        : `Series ${index + 1}`,
      color: colors[index % colors.length],
      values: labels.map((_, index) => {
        const value = sheet?.cells[`${first + index}:${column}`]?.value;
        return typeof value === "number" && Number.isFinite(value)
          ? value
          : null;
      }),
    };
  });
  const points = series.flatMap((item) =>
    item.values.filter((value): value is number => value !== null),
  );
  const minimum = points.reduce((minimum, value) => Math.min(minimum, value), 0),
    maximum = points.reduce((maximum, value) => Math.max(maximum, value), 1);
  const y = (value: number) =>
    220 - ((value - minimum) / (maximum - minimum || 1)) * 180;
  const x = (index: number) =>
    45 + ((index + 0.5) / Math.max(1, labels.length)) * 410;
  const paths: Array<{
    path: string;
    color: string;
    name: string;
    fill: boolean;
    opacity?: number;
  }> = [];
  if (chart.type === "pie") {
    const values = series[0]?.values ?? [];
    const total = values.reduce<number>(
      (sum, value) => sum + Math.max(0, value ?? 0),
      0,
    );
    const grouped = new Map<string, string[]>();
    let angle = -Math.PI / 2;
    for (let index = 0; index < values.length; index++) {
      const fraction = Math.max(0, values[index] ?? 0) / (total || 1);
      if (!fraction) continue;
      const next = angle + Math.min(0.99999999, fraction) * Math.PI * 2;
      const path = `M250 125 L${250 + Math.cos(angle) * 90} ${125 + Math.sin(angle) * 90} A90 90 0 ${fraction > 0.5 ? 1 : 0} 1 ${250 + Math.cos(next) * 90} ${125 + Math.sin(next) * 90} Z`;
      const color = colors[index % colors.length];
      const chunks = grouped.get(color) ?? [];
      chunks.push(path);
      grouped.set(color, chunks);
      angle = next;
    }
    for (const [color, chunks] of grouped)
      paths.push({
        color,
        path: chunks.join(" "),
        name: chart.title,
        fill: true,
      });
  } else
    for (const [seriesIndex, item] of series.entries()) {
      const chunks: string[] = [];
      let line = "";
      let segmentStart = -1;
      const close = (index: number) => {
        if (line)
          chunks.push(
            chart.type === "area"
              ? `${line} L${x(index - 1)} ${y(0)} L${x(segmentStart)} ${y(0)} Z`
              : line,
          );
        line = "";
        segmentStart = -1;
      };
      const numericX =
        chart.type === "scatter"
          ? labels.map(
              (_, index) =>
                sheet?.cells[`${first + index}:${startColumn}`]?.value,
            )
          : [];
      const xValues = numericX.filter(
        (value): value is number =>
          typeof value === "number" && Number.isFinite(value),
      );
      const xMin = Math.min(0, ...xValues),
        xMax = Math.max(1, ...xValues);
      for (let index = 0; index < item.values.length; index++) {
        const value = item.values[index];
        if (value === null) {
          close(index);
          continue;
        }
        if (chart.type === "column" || chart.type === "bar") {
          if (chart.type === "column") {
            const width =
              410 /
              Math.max(1, labels.length) /
              Math.max(1, series.length + 0.3);
            const left =
              x(index) -
              410 / Math.max(1, labels.length) / 2 +
              width * seriesIndex;
            chunks.push(
              `M${left} ${y(0)} H${left + width * 0.9} V${y(value)} H${left} Z`,
            );
          } else {
            const height =
              180 /
              Math.max(1, labels.length) /
              Math.max(1, series.length + 0.3);
            const top =
              40 +
              (index * 180) / Math.max(1, labels.length) +
              height * seriesIndex;
            const zero = 45 + ((0 - minimum) / (maximum - minimum || 1)) * 410;
            const end =
              45 + ((value - minimum) / (maximum - minimum || 1)) * 410;
            chunks.push(
              `M${zero} ${top} H${end} V${top + height * 0.9} H${zero} Z`,
            );
          }
        } else if (chart.type === "scatter") {
          const input = numericX[index];
          if (typeof input !== "number" || !Number.isFinite(input)) continue;
          const left = 45 + ((input - xMin) / (xMax - xMin || 1)) * 410;
          chunks.push(
            `M${left - 2} ${y(value)} a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0`,
          );
        } else {
          if (segmentStart < 0) segmentStart = index;
          line += `${line ? " L" : "M"}${x(index)} ${y(value)}`;
        }
      }
      close(item.values.length);
      paths.push({
        color: item.color,
        path: chunks.join(" "),
        name: item.name,
        fill: chart.type !== "line",
        opacity: chart.type === "area" ? 0.3 : undefined,
      });
    }
  return { paths, series, labels, minimum, maximum, empty: !points.length };
}
