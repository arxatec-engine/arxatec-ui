import type { LucideIcon } from "lucide-react";
interface Props {
  label: string;
  value: string;
  Icon: LucideIcon;
  onChange: (value: string) => void;
}
export const SpreadsheetColorControl = ({
  label,
  value,
  Icon,
  onChange,
}: Props) => (
  <label
    title={label}
    className="relative flex h-7 w-9 cursor-pointer items-center justify-center gap-1 rounded-md focus-within:ring-2 focus-within:ring-ring"
  >
    <Icon className="size-4" aria-hidden />
    <span className="h-1 w-2 rounded-sm" style={{ backgroundColor: value }} />
    <input
      type="color"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
    />
  </label>
);
