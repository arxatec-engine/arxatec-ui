import { useState } from "react";
import { Ellipsis } from "lucide-react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Label } from "@/components/label";
import { Popover, PopoverTrigger } from "@/components/popover";
import { SpreadsheetPopoverContent as PopoverContent } from "../popover_content";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type {
  WorkbookChart,
  WorkbookImage,
} from "../../engine/domain/types.js";

interface Props {
  object: WorkbookImage | WorkbookChart;
  onEdit?: () => void;
}

export const SpreadsheetObjectProperties = ({ object, onEdit }: Props) => {
  const editor = useSpreadsheetAdvanced();
  const [width, setWidth] = useState(object.width),
    [height, setHeight] = useState(object.height);
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  if (!editor || editor.readOnly) return null;
  const image = "mediaId" in object;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setWidth(object.width);
          setHeight(object.height);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          className="absolute right-1 top-1 z-20 size-6 border bg-background"
          variant="ghost"
          size="icon"
          aria-label={editor.labels.editObject}
        >
          <Ellipsis className="size-3" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-56"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (working) return;
            setWorking(true);
            void editor
              .apply({
                operations: [
                  image
                    ? {
                        kind: "image_set",
                        image: { ...object, width, height },
                        requireExisting: true,
                      }
                    : {
                        kind: "chart_set",
                        chart: { ...object, width, height },
                      },
                ],
              })
              .then(
                (accepted) => {
                  if (accepted) setOpen(false);
                },
                (error: unknown) => editor.reportError(error),
              )
              .finally(() => setWorking(false));
          }}
        >
          <Label className="grid gap-1">
            {editor.labels.width}
            <Input
              type="number"
              step="any"
              min={1}
              max={4096}
              required
              value={width}
              onChange={(event) => setWidth(Number(event.target.value))}
            />
          </Label>
          <Label className="grid gap-1">
            {editor.labels.height}
            <Input
              type="number"
              step="any"
              min={1}
              max={4096}
              required
              value={height}
              onChange={(event) => setHeight(Number(event.target.value))}
            />
          </Label>
          <Button type="submit" size="sm" disabled={working}>
            {editor.labels.apply}
          </Button>
          {onEdit && (
            <Button type="button" size="sm" variant="outline" onClick={onEdit}>
              {editor.labels.editObject}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() =>
              void editor.apply({
                operations: [
                  image
                    ? {
                        kind: "image_remove",
                        id: object.id,
                        requireExisting: true,
                      }
                    : { kind: "chart_remove", id: object.id },
                ],
              })
            }
          >
            {editor.labels.remove}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
};
