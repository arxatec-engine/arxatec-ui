const SPREADSHEET_RIBBON_LABELS = {
  linkShort: "Link",
  imageShort: "Image",
  chartShort: "Chart",
  pivotShort: "Pivot table",
  elements: "Elements",
  analysis: "Analysis",
  structure: "Structure",
} as const;
export const SPREADSHEET_ADVANCED_LABELS = {
  ...SPREADSHEET_RIBBON_LABELS,
  invalidRange: "Enter a valid cell range.",
  dimensions: "Rows and columns",
  sheets: "Manage sheets",
  addSheet: "Add sheet",
  sheetName: "Sheet name",
  renameSheet: "Rename sheet",
  duplicateSheet: "Duplicate sheet",
  deleteSheet: "Delete sheet",
  moveLeft: "Move left",
  moveRight: "Move right",
  cancel: "Cancel",
  apply: "Apply",
  insertRow: "Insert row",
  deleteRow: "Delete row",
  insertColumn: "Insert column",
  deleteColumn: "Delete column",
  formula: "Formula",
  formulaPlaceholder: "Value or formula, for example =SUM(A1:A10)",
  link: "Insert link",
  url: "URL",
  text: "Display text",
  image: "Insert image",
  chart: "Insert chart",
  pivot: "Insert pivot table",
  title: "Title",
  type: "Type",
  source: "Source range",
  target: "Target cell",
  width: "Width",
  height: "Height",
  remove: "Remove",
  editObject: "Edit object",
  refreshPivot: "Refresh pivot table",
  column: "Column",
  bar: "Bar",
  line: "Line",
  pie: "Pie",
  area: "Area",
  scatter: "Scatter",
  headers: "First row contains headers",
  rows: "Row fields",
  columns: "Column fields",
  values: "Value field",
  aggregation: "Aggregation",
  sum: "Sum",
  count: "Count",
  average: "Average",
  min: "Minimum",
  max: "Maximum",
  noField: "None",
  fields: "Fields",
  filters: "Filters",
  allValues: "All values",
  blankValue: "(Blank)",
  textValue: "Text",
  numberValue: "Number",
  booleanValue: "Boolean",
  emptyTextValue: "Empty text",
  filterValuesLimit: "The first 1,000 distinct values are listed.",
  freeze: "Freeze panes",
  unfreeze: "Unfreeze panes",
  filter: "Toggle filter",
  sortAscending: "Sort ascending",
  sortDescending: "Sort descending",
  calculationError:
    "Calculation could not finish. Review the formulas or pivot table destination.",
  sheet: "Sheet",
  copy: "Copy",
  localRecovery: "Download recovery copy",
  recoveryDescription:
    "A recovery copy may contain pending calculations and the last successful pivot report. Text still being edited must be confirmed or copied separately.",
  deleteSheetDescription: "All content on this sheet will be removed.",
} as const;

export type SpreadsheetAdvancedLabels = {
  [
    Key in Exclude<
      keyof typeof SPREADSHEET_ADVANCED_LABELS,
      keyof typeof SPREADSHEET_RIBBON_LABELS
    >
  ]: string;
} & Partial<{ [Key in keyof typeof SPREADSHEET_RIBBON_LABELS]: string }> & {
    resizeObject?: string;
    resizeDirections?: Partial<
      Record<
        import("../types/object_interaction").SpreadsheetResizeHandle,
        string
      >
    >;
  };
