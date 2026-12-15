import type { ComponentProps } from "react";
import { DropdownMenuContent } from "@/components/dropdown_menu";
import { cn } from "@/utilities/class";
import { useSpreadsheetAppearance } from "../../contexts/appearance";
export const SpreadsheetDropdownMenuContent = (
  props: ComponentProps<typeof DropdownMenuContent>,
) => {
  const appearance = useSpreadsheetAppearance();
  return (
    <DropdownMenuContent
      {...props}
      className={cn(
        "spreadsheet-popover",
        appearance === "light" && "spreadsheet-light",
        props.className,
      )}
    />
  );
};
