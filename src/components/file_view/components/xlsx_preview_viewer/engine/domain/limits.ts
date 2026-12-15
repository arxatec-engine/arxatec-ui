export const WORKBOOK_LIMITS = {
  bytes: 20 * 1024 * 1024,
  expandedBytes: 64 * 1024 * 1024,
  partBytes: 8 * 1024 * 1024,
  entries: 2_000,
  sheets: 50,
  rows: 20_000,
  columns: 512,
  cells: 100_000,
  transactionOperations: 1_000,
  inputLength: 32_767,
  objects: 100,
  imageParts: 40,
  totalMediaBytes: 32 * 1024 * 1024,
  pivotSourceCells: 100_000,
  mediaBytes: 5 * 1024 * 1024,
} as const;

export const WORKBOOK_PROTOCOL = "arxatec-xlsx/1";
