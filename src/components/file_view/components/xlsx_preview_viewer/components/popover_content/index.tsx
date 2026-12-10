import type { ComponentProps } from "react";
import { PopoverContent } from "@/components/popover";
import { cn } from "@/utilities/class";
import { useSpreadsheetAppearance } from "../../contexts/appearance";
export const SpreadsheetPopoverContent = (
  props: ComponentProps<typeof PopoverContent>,
) => {
  const appearance = useSpreadsheetAppearance();
  return (
    <PopoverContent
      {...props}
      className={cn(
        "spreadsheet-popover",
        appearance === "light" && "spreadsheet-light",
        props.className,
      )}
    />
  );
};
