import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  WrapText,
} from "lucide-react";
import { Button } from "@/components/button";
import { cn } from "@/utilities/class";
import type { SpreadsheetFormatControlsProps } from "../../types/format_controls";
export const SpreadsheetAlignmentControls = ({
  format,
  labels,
  onChange,
  className,
}: SpreadsheetFormatControlsProps) => (
  <div
    data-slot="spreadsheet-alignment-controls"
    className={cn("grid gap-1", className)}
  >
    <div className="flex items-center gap-1">
      {(
        [
          { value: "left", Icon: AlignLeft },
          { value: "center", Icon: AlignCenter },
          { value: "right", Icon: AlignRight },
        ] as const
      ).map(({ value, Icon }) => (
        <Button
          key={value}
          size="icon"
          variant="ghost"
          aria-label={labels[value]}
          aria-pressed={(format.horizontal ?? "left") === value}
          onClick={() => onChange({ horizontal: value })}
        >
          <Icon className="size-4" />
        </Button>
      ))}
      <span className="mx-1 h-4 border-l" />
      {(
        [
          { value: "top", Icon: AlignVerticalJustifyStart },
          { value: "middle", Icon: AlignVerticalJustifyCenter },
          { value: "bottom", Icon: AlignVerticalJustifyEnd },
        ] as const
      ).map(({ value, Icon }) => (
        <Button
          key={value}
          size="icon"
          variant="ghost"
          aria-label={labels[value]}
          aria-pressed={(format.vertical ?? "bottom") === value}
          onClick={() => onChange({ vertical: value })}
        >
          <Icon className="size-4" />
        </Button>
      ))}
    </div>
    <Button
      variant="ghost"
      size="sm"
      className="w-fit"
      aria-pressed={!!format.wrap}
      onClick={() => onChange({ wrap: !format.wrap })}
    >
      <WrapText className="size-4" />
      {labels.wrap}
    </Button>
  </div>
);
