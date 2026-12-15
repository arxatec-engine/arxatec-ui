import type { ComponentProps } from "react";
import { DialogContent } from "@/components/dialog";
import { cn } from "@/utilities/class";
import { useSpreadsheetAppearance } from "../../contexts/appearance";
export const SpreadsheetDialogContent = (
  props: ComponentProps<typeof DialogContent>,
) => {
  const appearance = useSpreadsheetAppearance();
  return (
    <DialogContent
      {...props}
      className={cn(
        "spreadsheet-popover",
        appearance === "light" && "spreadsheet-light",
        props.className,
      )}
    />
  );
};
