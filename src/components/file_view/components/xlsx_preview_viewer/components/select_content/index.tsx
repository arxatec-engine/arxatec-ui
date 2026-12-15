import type { ComponentProps } from "react";
import { SelectContent } from "@/components/select";
import { cn } from "@/utilities/class";
import { useSpreadsheetAppearance } from "../../contexts/appearance";
export const SpreadsheetSelectContent = (
  props: ComponentProps<typeof SelectContent>,
) => {
  const appearance = useSpreadsheetAppearance();
  return (
    <SelectContent
      {...props}
      className={cn(
        "spreadsheet-popover",
        appearance === "light" && "spreadsheet-light",
        props.className,
      )}
    />
  );
};
