import {
  Bold,
  Italic,
  PaintBucket,
  Strikethrough,
  Underline,
  Baseline,
} from "lucide-react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { cn } from "@/utilities/class";
import { SPREADSHEET_FONTS } from "../../constants/editor";
import type { SpreadsheetFormatControlsProps } from "../../types/format_controls";
import { SpreadsheetFormatSelect } from "../format_select";
import { SpreadsheetColorControl } from "../color_control";
export const SpreadsheetFontControls = ({
  format,
  labels,
  onChange,
  className,
}: SpreadsheetFormatControlsProps) => (
  <div
    data-slot="spreadsheet-font-controls"
    className={cn("grid gap-1", className)}
  >
    <div className="flex items-center gap-1">
      <SpreadsheetFormatSelect
        compact
        label={labels.font}
        value={format.fontName ?? "Calibri"}
        options={SPREADSHEET_FONTS.map((name) => ({
          value: name,
          label: name,
        }))}
        onChange={(fontName) => onChange({ fontName })}
        className="w-36"
      />
      <Input
        key={format.fontSize}
        type="number"
        min={6}
        max={96}
        defaultValue={format.fontSize ?? 11}
        aria-label={labels.fontSize}
        className="w-14"
        onBlur={(event) => {
          if (
            event.target.validity.valid &&
            event.target.value &&
            Number(event.target.value) !== (format.fontSize ?? 11)
          )
            onChange({ fontSize: Number(event.target.value) });
        }}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label={labels.increaseFontSize ?? "Increase font size"}
        disabled={(format.fontSize ?? 11) >= 96}
        onClick={() =>
          onChange({ fontSize: Math.min(96, (format.fontSize ?? 11) + 1) })
        }
      >
        <span aria-hidden className="text-xs">
          A<sup>↑</sup>
        </span>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={labels.decreaseFontSize ?? "Decrease font size"}
        disabled={(format.fontSize ?? 11) <= 6}
        onClick={() =>
          onChange({ fontSize: Math.max(6, (format.fontSize ?? 11) - 1) })
        }
      >
        <span aria-hidden className="text-xs">
          A<sup>↓</sup>
        </span>
      </Button>
    </div>
    <div className="flex items-center gap-1">
      {(
        [
          { key: "bold", Icon: Bold },
          { key: "italic", Icon: Italic },
          { key: "underline", Icon: Underline },
          { key: "strike", Icon: Strikethrough },
        ] as const
      ).map(({ key, Icon }) => (
        <Button
          key={key}
          variant="ghost"
          size="icon"
          aria-label={labels[key]}
          aria-pressed={!!format[key]}
          onClick={() => onChange({ [key]: !format[key] })}
        >
          <Icon className="size-4" />
        </Button>
      ))}
      <span className="mx-1 h-4 border-l" />
      <SpreadsheetColorControl
        label={labels.textColor}
        value={format.color ?? "#000000"}
        Icon={Baseline}
        onChange={(color) => onChange({ color })}
      />
      <SpreadsheetColorControl
        label={labels.fillColor}
        value={format.fill ?? "#ffffff"}
        Icon={PaintBucket}
        onChange={(fill) => onChange({ fill })}
      />
    </div>
  </div>
);
