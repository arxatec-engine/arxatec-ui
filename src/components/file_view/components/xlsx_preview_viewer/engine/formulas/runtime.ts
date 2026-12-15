import {
  CellValueType,
  DateSystem,
  LocaleType,
  Univer,
  type ICellData,
  type IWorkbookData,
} from "@univerjs/core";
import { FUniver } from "@univerjs/core/facade";
import { UniverRenderEnginePlugin } from "@univerjs/engine-render";
import { UniverDocsPlugin } from "@univerjs/docs";
import {
  FormulaCalculationSessionService,
  FormulaCalculationTriggerService,
  IDefinedNamesService,
  UniverFormulaEnginePlugin,
} from "@univerjs/engine-formula";
import { UniverSheetsPlugin } from "@univerjs/sheets";
import {
  TriggerCalculationController,
  UniverSheetsFormulaPlugin,
} from "@univerjs/sheets-formula";
import { UniverSheetsNumfmtPlugin } from "@univerjs/sheets-numfmt";
import "@univerjs/engine-formula/facade";
import "@univerjs/sheets/facade";
import "@univerjs/sheets-formula/facade";
import type { Cell, CellErrorValue } from "exceljs";

import type { WorkbookJournal } from "../workbook/journal.js";
import type { EngineState } from "../domain/state.js";
import { contextualFormula, seededValue } from "./context.js";
import { cachedExternalFormulaCells } from "../capabilities/external_calculation.js";

function formulaCell(
  cell: Cell,
  state: EngineState,
  sheetId: string,
  cached = false,
): ICellData {
  const date1904 = Boolean(state.workbook.properties.date1904);
  const identity = state.sheets.find((sheet) => sheet.id === sheetId)!;
  if (cell.formula && !cached)
    return {
      f: `=${contextualFormula(cell.formula, `${sheetId}:${identity.rows[Number(cell.row) - 1]}:${identity.columns[Number(cell.col) - 1]}`, state.calculationContext, date1904)}`,
    };
  const value = cell.formula && cached ? cell.result : cell.value;
  if (value instanceof Date)
    return {
      v: value.getTime() / 86_400_000 + (date1904 ? 24_107 : 25_569),
      t: CellValueType.NUMBER,
    };
  if (typeof value === "boolean")
    return { v: value ? 1 : 0, t: CellValueType.BOOLEAN };
  if (typeof value === "string" || typeof value === "number")
    return { v: value };
  if (value && typeof value === "object" && "error" in value)
    return { v: value.error };
  return { v: value === null || value === undefined ? null : cell.text };
}

const volatileFormula = /\b(?:NOW|TODAY|RAND|RANDBETWEEN|RANDARRAY)\s*\(/i;

function workbookData(
  state: EngineState,
  volatileCells: Set<string>,
  frozen: Set<string>,
): Partial<IWorkbookData> {
  const sheets: IWorkbookData["sheets"] = {};
  for (const identity of state.sheets) {
    const sheet = state.workbook.getWorksheet(identity.nativeId)!;
    const cellData: Record<number, Record<number, ICellData>> = {};
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        if (cell.formula && volatileFormula.test(cell.formula))
          volatileCells.add(
            `${identity.nativeId}:${row.number - 1}:${Number(cell.col) - 1}`,
          );
        (cellData[row.number - 1] ??= {})[Number(cell.col) - 1] = formulaCell(
          cell,
          state,
          identity.id,
          frozen.has(`${sheet.id}:${row.number - 1}:${Number(cell.col) - 1}`),
        );
      }),
    );
    sheets[identity.id] = {
      id: identity.id,
      name: identity.name,
      rowCount: identity.rows.length,
      columnCount: identity.columns.length,
      cellData,
    };
  }
  return {
    id: "arxatec",
    name: "Workbook",
    sheetOrder: state.sheets.map((sheet) => sheet.id),
    sheets,
    dateSystem: state.workbook.properties.date1904
      ? DateSystem.Date1904
      : DateSystem.Date1900,
  };
}

function resultValue(
  value: ICellData,
): string | number | boolean | CellErrorValue | undefined {
  if (value.t === CellValueType.BOOLEAN) return Boolean(value.v);
  if (
    typeof value.v === "string" &&
    /^#(?:N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!|SPILL!|CALC!)/.test(
      value.v,
    )
  ) {
    switch (value.v) {
      case "#N/A":
      case "#REF!":
      case "#VALUE!":
      case "#DIV/0!":
      case "#NAME?":
      case "#NUM!":
      case "#NULL!":
        return { error: value.v };
      default:
        return { error: "#VALUE!" };
    }
  }
  return typeof value.v === "string" ||
    typeof value.v === "number" ||
    typeof value.v === "boolean"
    ? value.v
    : undefined;
}

export class WorkbookFormulaRuntime {
  private readonly univer = new Univer({
    locale: LocaleType.EN_US,
    locales: { [LocaleType.EN_US]: {} },
  });
  private readonly api: FUniver;
  private structuralRevision = -1;
  private context = "";
  private readonly volatileCells = new Set<string>();
  private frozen = new Set<string>();
  private frozenStamp = "";
  get pendingExternalCalculation(): boolean {
    return this.frozen.size > 0;
  }
  private readonly state: EngineState;
  private journal?: WorkbookJournal;
  private readonly results: { unsubscribe(): void };

  constructor(state: EngineState) {
    this.state = state;
    for (const plugin of [
      UniverRenderEnginePlugin,
      UniverFormulaEnginePlugin,
      UniverDocsPlugin,
      UniverSheetsPlugin,
      UniverSheetsFormulaPlugin,
      UniverSheetsNumfmtPlugin,
    ])
      this.univer.registerPlugin(plugin);
    this.api = FUniver.newAPI(this.univer);
    this.api
      .getFormula()
      .registerFunction("_ARX_RANDBETWEEN", (random, lower, upper) => {
        if (
          typeof random !== "number" ||
          typeof lower !== "number" ||
          typeof upper !== "number"
        )
          return "#VALUE!";
        const minimum = Math.ceil(lower),
          maximum = Math.floor(upper);
        return minimum > maximum
          ? "#NUM!"
          : minimum + Math.floor(random * (maximum - minimum + 1));
      });
    this.api
      .getFormula()
      .registerFunction(
        "_ARX_RANDARRAY",
        (
          seed,
          rows = 1,
          columns = 1,
          minimum = 0,
          maximum = 1,
          whole = false,
        ) => {
          if (
            typeof seed !== "number" ||
            typeof rows !== "number" ||
            typeof columns !== "number" ||
            typeof minimum !== "number" ||
            typeof maximum !== "number" ||
            !Number.isInteger(rows) ||
            !Number.isInteger(columns) ||
            rows < 1 ||
            columns < 1 ||
            rows * columns > 100000 ||
            maximum < minimum
          )
            return "#VALUE!";
          return Array.from({ length: rows }, (_, row) =>
            Array.from({ length: columns }, (_, column) => {
              const random = seededValue(
                Math.floor(seed * 4294967296),
                `${row}:${column}`,
              );
              return whole
                ? Math.floor(
                    random * (Math.floor(maximum) - Math.ceil(minimum) + 1),
                  ) + Math.ceil(minimum)
                : minimum + random * (maximum - minimum);
            }),
          );
        },
      );
    this.results = this.univer
      .__getInjector()
      .get(FormulaCalculationSessionService)
      .resultApplied$.subscribe((result) => {
        for (const [sheetId, rows] of Object.entries(
          result.unitData.arxatec ?? {},
        )) {
          const identity = this.state.sheets.find(
            (sheet) => sheet.id === sheetId,
          );
          if (!identity) continue;
          const sheet = this.state.workbook.getWorksheet(identity.nativeId)!;
          for (const [row, columns] of Object.entries(rows))
            for (const [column, value] of Object.entries(columns ?? {})) {
              if (!value) continue;
              const cell = sheet.getCell(Number(row) + 1, Number(column) + 1);
              if (
                cell.formula &&
                !this.frozen.has(`${sheet.id}:${row}:${column}`)
              ) {
                this.journal?.cell(sheet.id, Number(row), Number(column));
                cell.value = {
                  formula: cell.formula,
                  result: resultValue(value),
                };
              }
            }
        }
      });
  }

  async calculate(journal: WorkbookJournal): Promise<void> {
    this.journal = journal;
    const state = this.state;
    const context = JSON.stringify(state.calculationContext);
    const frozen = cachedExternalFormulaCells(state);
    const frozenStamp = [...frozen].sort().join("|");
    if (
      this.structuralRevision === state.structuralRevision &&
      this.context === context &&
      !state.dirtyCells.size &&
      frozenStamp === this.frozenStamp
    )
      return;
    const changedExternal = frozenStamp !== this.frozenStamp;
    this.frozen = frozen;
    this.frozenStamp = frozenStamp;
    if (
      this.structuralRevision !== state.structuralRevision ||
      changedExternal
    ) {
      const previous = this.api.getWorkbook("arxatec");
      if (previous) this.api.disposeUnit("arxatec");
      this.volatileCells.clear();
      this.api.createWorkbook(
        workbookData(state, this.volatileCells, this.frozen),
      );
      this.univer
        .__getInjector()
        .get(IDefinedNamesService)
        .registerDefinedNames(
          "arxatec",
          Object.fromEntries(
            state.workbook.definedNames.model.map((entry, index) => [
              `name:${index}`,
              {
                id: `name:${index}`,
                name: entry.name,
                formulaOrRefString: entry.ranges.join(","),
              },
            ]),
          ),
        );
      this.univer.__getInjector().get(TriggerCalculationController);
      this.univer.__getInjector().get(FormulaCalculationTriggerService).start();
      this.structuralRevision = state.structuralRevision;
    } else {
      const book = this.api.getWorkbook("arxatec")!;
      if (this.context !== context)
        for (const key of this.volatileCells) state.dirtyCells.add(key);
      if (!state.dirtyCells.size) {
        this.context = context;
        return;
      }
      for (const key of state.dirtyCells) {
        const [nativeId, row, column] = key.split(":").map(Number);
        const identity = state.sheets.find(
          (sheet) => sheet.nativeId === nativeId,
        );
        if (!identity) continue;
        const sheet = state.workbook.getWorksheet(nativeId)!;
        const cell = sheet.getCell(row + 1, column + 1);
        if (cell.formula && volatileFormula.test(cell.formula))
          this.volatileCells.add(key);
        else this.volatileCells.delete(key);
        book
          .getSheetByName(identity.name)!
          .getRange(row, column, 1, 1)
          .setValue(
            formulaCell(
              sheet.getCell(row + 1, column + 1),
              state,
              identity.id,
              this.frozen.has(key),
            ),
          );
      }
    }
    await this.api.getFormula().onCalculationResultApplied(10_000);
    state.dirtyCells.clear();
    this.context = context;
  }

  destroy(): void {
    this.results.unsubscribe();
    this.univer.dispose();
  }
}
