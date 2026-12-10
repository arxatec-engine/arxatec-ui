import { Banknote, Percent } from "lucide-react";
import { Button } from "@/components/button";
import { SPREADSHEET_NUMBER_FORMATS } from "../../constants/editor";
import { cn } from "@/utilities/class";
import type { SpreadsheetFormatControlsProps } from "../../types/format_controls";
import { decimalNumberFormat } from "../../utilities/number_format";
import { SpreadsheetFormatSelect } from "../format_select";
export const SpreadsheetNumberControls = ({
  format,
  labels,
  onChange,
  currencyFormat,
  className,
}: SpreadsheetFormatControlsProps) => {
  const options = SPREADSHEET_NUMBER_FORMATS.map(({ key, value }) => ({
    value: key === "currency" ? (currencyFormat ?? value) : value,
    label: labels[key],
  }));
  if (
    format.numberFormat &&
    !options.some((option) => option.value === format.numberFormat)
  )
    options.push({ value: format.numberFormat, label: format.numberFormat });
  return (
    <div
      data-slot="spreadsheet-number-controls"
      className={cn("grid gap-1", className)}
    >
      <SpreadsheetFormatSelect
        compact
        label={labels.numberFormat}
        value={format.numberFormat ?? "General"}
        options={options}
        onChange={(numberFormat) => onChange({ numberFormat })}
      />
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={labels.currency}
          onClick={() =>
            onChange({ numberFormat: currencyFormat ?? '"$"#,##0.00' })
          }
        >
          <Banknote className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={labels.percent}
          onClick={() => onChange({ numberFormat: "0.00%" })}
        >
          <Percent className="size-4" />
        </Button>
        <span className="mx-1 h-4 border-l" />
        {([-1, 1] as const).map((change) => {
          const next = decimalNumberFormat(format.numberFormat, change);
          return (
            <Button
              key={change}
              variant="ghost"
              size="icon"
              aria-label={
                change === 1
                  ? (labels.increaseDecimals ?? "Increase decimal places")
                  : (labels.decreaseDecimals ?? "Decrease decimal places")
              }
              disabled={
                next === null || next === (format.numberFormat ?? "General")
              }
              onClick={() => {
                if (next !== null) onChange({ numberFormat: next });
              }}
            >
              <span aria-hidden className="font-mono text-[10px]">
                {change === 1 ? "←.00" : ".0→"}
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
};
