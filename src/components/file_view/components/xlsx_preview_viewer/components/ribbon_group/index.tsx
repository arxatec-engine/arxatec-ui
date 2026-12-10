import type { ReactNode } from "react";
import { cn } from "@/utilities/class";

interface Props {
  label: string;
  children: ReactNode;
  className?: string;
}

export const SpreadsheetRibbonGroup = ({
  label,
  children,
  className,
}: Props) => (
  <div
    data-slot="spreadsheet-ribbon-group"
    role="group"
    aria-label={label}
    className={cn(
      "flex shrink-0 flex-col justify-between gap-2 border-r px-4 py-2 last:border-r-0",
      className,
    )}
  >
    {children}
    <span className="text-center text-[11px] text-muted-foreground">
      {label}
    </span>
  </div>
);
