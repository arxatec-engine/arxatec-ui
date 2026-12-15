import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/button";
import { ScrollArea, ScrollBar } from "@/components/scroll_area";
import { Tabs, TabsList, TabsTrigger } from "@/components/tabs";
import { cn } from "@/utilities/class";
import type { SpreadsheetSheet } from "../../types";
interface Props {
  sheets: SpreadsheetSheet[];
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  className?: string;
}
export const SpreadsheetSheetTabs = ({
  sheets,
  value,
  onValueChange,
  label,
  className,
}: Props) => {
  const key = (sheet: SpreadsheetSheet, index: number) =>
    sheet.id ?? String(index);
  const index = sheets.findIndex((sheet, index) => key(sheet, index) === value);
  return (
    <div className={cn("flex min-w-0 items-center gap-1", className)}>
      <Button
        variant="ghost"
        size="icon"
        className="size-6 shrink-0"
        aria-label={`${label}: ←`}
        disabled={index <= 0}
        onClick={() => onValueChange(key(sheets[index - 1], index - 1))}
      >
        <ChevronLeft className="size-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="mr-1 size-6 shrink-0"
        aria-label={`${label}: →`}
        disabled={index < 0 || index >= sheets.length - 1}
        onClick={() => onValueChange(key(sheets[index + 1], index + 1))}
      >
        <ChevronRight className="size-3.5" />
      </Button>
      <ScrollArea data-slot="spreadsheet-sheet-tabs" className="min-w-0">
        <Tabs value={value} onValueChange={onValueChange} className="w-max">
          <TabsList aria-label={label}>
            {sheets.map((sheet, index) => (
              <TabsTrigger key={key(sheet, index)} value={key(sheet, index)}>
                {sheet.name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
};
