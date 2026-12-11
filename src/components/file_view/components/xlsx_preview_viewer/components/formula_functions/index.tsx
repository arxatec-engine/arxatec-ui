import { useRef, useState } from "react";
import { Button } from "@/components/button";
import { Popover, PopoverTrigger } from "@/components/popover";
import { SpreadsheetPopoverContent } from "../popover_content";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { SPREADSHEET_FORMULA_FUNCTIONS } from "../../utilities/formula_functions";

interface Props {
  label: string;
  disabled: boolean;
  onChoose: (name: string) => void;
}

export const SpreadsheetFormulaFunctions = ({
  label,
  disabled,
  onChoose,
}: Props) => {
  const [open, setOpen] = useState(false);
  const choosing = useRef(false);
  const editor = useSpreadsheetAdvanced();
  const names = {
    SUM: editor?.labels.sum,
    AVERAGE: editor?.labels.average,
    MIN: editor?.labels.min,
    MAX: editor?.labels.max,
    COUNT: editor?.labels.count,
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={label}
          className="size-7 shrink-0 font-serif italic"
          onPointerDown={(event) => event.preventDefault()}
        >
          fx
        </Button>
      </PopoverTrigger>
      <SpreadsheetPopoverContent
        className="grid w-64 gap-1 rounded-lg p-2"
        align="start"
        onCloseAutoFocus={(event) => {
          if (choosing.current) event.preventDefault();
          choosing.current = false;
        }}
      >
        {SPREADSHEET_FORMULA_FUNCTIONS.map((name) => (
          <Button
            key={name}
            type="button"
            variant="ghost"
            className="justify-between"
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => {
              choosing.current = true;
              setOpen(false);
              onChoose(name);
            }}
          >
            <span className="font-mono">{name}</span>
            <span className="text-muted-foreground">{names[name]}</span>
          </Button>
        ))}
      </SpreadsheetPopoverContent>
    </Popover>
  );
};
