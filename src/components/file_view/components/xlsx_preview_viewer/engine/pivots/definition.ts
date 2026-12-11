import type { EngineState } from "../domain/state.js";
import type { WorkbookPivot, CellValue } from "../domain/types.js";
import type { PivotData } from "./data.js";
import type { PivotReport } from "./report.js";
import { XML_NS, xmlText } from "../package/xml.js";
import { rangeReference } from "../package/range.js";

function fieldItems(
  data: PivotData,
  field: number,
  allowed?: CellValue[],
): string {
  return `<items count="${data.shared[field].length}">${data.shared[field].map((value, index) => `<item x="${index}"${allowed?.length && !allowed.includes(value) ? ' h="1"' : ""}/>`).join("")}</items>`;
}

export function pivotTableDefinition(
  state: EngineState,
  pivot: WorkbookPivot,
  data: PivotData,
  report: PivotReport,
  cacheId: number,
): string {
  const fields = data.headers
    .map((_, index) => {
      const filter = pivot.filters.find((entry) => entry.field === index);
      const axis = pivot.rows.includes(index)
        ? "axisRow"
        : pivot.columns.includes(index)
          ? "axisCol"
          : filter
            ? "axisPage"
            : undefined;
      const measure = pivot.values.some((value) => value.field === index);
      return `<pivotField${axis ? ` axis="${axis}"` : ""}${measure ? ' dataField="1"' : ""} showAll="0" defaultSubtotal="0"${filter && filter.values.length > 1 ? ' multipleItemSelectionAllowed="1"' : ""}>${axis ? fieldItems(data, index, filter?.values) : ""}</pivotField>`;
    })
    .join("");
  const rowFields = pivot.rows.length
    ? `<rowFields count="${pivot.rows.length}">${pivot.rows.map((field) => `<field x="${field}"/>`).join("")}</rowFields>`
    : "";
  const rowItems = pivot.rows.length
    ? `<rowItems count="${report.rowKeys.length + 1}">${report.rowKeys.map((tuple) => `<i>${tuple.map((value, position) => `<x v="${data.shared[pivot.rows[position]].findIndex((item) => item === value)}"/>`).join("")}</i>`).join("")}<i t="grand"><x/></i></rowItems>`
    : "";
  const columns = [...pivot.columns, ...(pivot.values.length > 1 ? [-2] : [])];
  const colFields = columns.length
    ? `<colFields count="${columns.length}">${columns.map((field) => `<field x="${field}"/>`).join("")}</colFields>`
    : "";
  const colItems = columns.length
    ? `<colItems count="${report.columnKeys.length * pivot.values.length}">${report.columnKeys.map((tuple) => pivot.values.map((_, measure) => `<i i="${measure}">${tuple.map((value, position) => `<x v="${data.shared[pivot.columns[position]].findIndex((item) => item === value)}"/>`).join("")}${pivot.values.length > 1 ? `<x v="${measure}"/>` : ""}</i>`).join("")).join("")}</colItems>`
    : "";
  const pages = pivot.filters.filter(
    (filter) =>
      !pivot.rows.includes(filter.field) &&
      !pivot.columns.includes(filter.field),
  );
  const pageFields = pages.length
    ? `<pageFields count="${pages.length}">${pages.map((filter) => `<pageField fld="${filter.field}" hier="-1"${filter.values.length === 1 ? ` item="${data.shared[filter.field].findIndex((value) => value === filter.values[0])}"` : ""}/>`).join("")}</pageFields>`
    : "";
  const values = `<dataFields count="${pivot.values.length}">${pivot.values.map((value) => `<dataField name="${xmlText(value.name)}" fld="${value.field}" subtotal="${value.aggregation}" baseField="0" baseItem="0" numFmtId="0"/>`).join("")}</dataFields>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><pivotTableDefinition xmlns="${XML_NS.main}" name="${xmlText(pivot.name)}" cacheId="${cacheId}" dataCaption="Values" grandTotalCaption="Grand Total" rowGrandTotals="1" colGrandTotals="0" compact="0" compactData="0" outline="1" outlineData="1" multipleFieldFilters="0" createdVersion="8" updatedVersion="8" minRefreshableVersion="3"><location ref="${rangeReference(state, report.range)}" firstHeaderRow="1" firstDataRow="1" firstDataCol="${Math.max(1, pivot.rows.length)}"/><pivotFields count="${data.headers.length}">${fields}</pivotFields>${rowFields}${rowItems}${colFields}${colItems}${pageFields}${values}<pivotTableStyleInfo name="PivotStyleLight16" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0" showLastColumn="1"/></pivotTableDefinition>`;
}
