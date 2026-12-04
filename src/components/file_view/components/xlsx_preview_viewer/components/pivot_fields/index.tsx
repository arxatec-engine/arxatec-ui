import { Label } from "@/components/label";
import { ScrollArea } from "@/components/scroll_area";

interface Props {
  title: string;
  headers: string[];
  selected: number[];
  onToggle: (field: number) => void;
}

export const SpreadsheetPivotFields = ({
  title,
  headers,
  selected,
  onToggle,
}: Props) => (
  <fieldset className="min-w-0 rounded-md border p-2">
    <legend className="px-1 text-xs">{title}</legend>
    <ScrollArea className="h-28">
      <div className="grid gap-2 p-1">
        {headers.map((header, field) => (
          <Label key={field} className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={selected.includes(field)}
              onChange={() => onToggle(field)}
            />
            {header}
          </Label>
        ))}
      </div>
    </ScrollArea>
  </fieldset>
);
