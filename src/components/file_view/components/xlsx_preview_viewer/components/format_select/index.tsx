import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/select";
import { SpreadsheetSelectContent as SelectContent } from "../select_content";
import { cn } from "@/utilities/class";

interface Props {
  className?: string;
  compact?: boolean;
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}

export const SpreadsheetFormatSelect = ({
  label,
  value,
  options,
  onChange,
  className,
  compact,
}: Props) => (
  <label
    data-slot="spreadsheet-format-select"
    className={cn("grid gap-1 text-xs", className)}
  >
    <span className={compact ? "sr-only" : undefined}>{label}</span>
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label={label} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="spreadsheet-popover">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </label>
);
