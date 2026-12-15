import { useState } from "react";
import { Link } from "lucide-react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Label } from "@/components/label";
import { Popover, PopoverTrigger } from "@/components/popover";
import { SpreadsheetPopoverContent as PopoverContent } from "../popover_content";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
}

export const SpreadsheetLinkControl = ({ sheet, selection }: Props) => {
  const editor = useSpreadsheetAdvanced();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const identity = editor?.identities.find((entry) => entry.id === sheet.id);
  if (!editor || !identity || editor.readOnly) return null;
  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        if (value && selection) {
          const cell =
            sheet.cells[`${selection.focus.row}:${selection.focus.column}`];
          setUrl(cell?.hyperlink ?? "");
          setText(cell?.text ?? "");
        }
        setOpen(value);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-auto min-w-28 flex-col gap-2 px-3 py-2"
          disabled={!selection}
          aria-label={editor.labels.link}
        >
          <Link className="size-5" aria-hidden />
          {editor.labels.linkShort ?? editor.labels.link}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="spreadsheet-popover w-80 rounded-lg"
      >
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (selection)
              void editor
                .apply({
                  operations: [
                    {
                      kind: "hyperlink",
                      address: editor.address(
                        identity,
                        selection.focus.row,
                        selection.focus.column,
                      ),
                      url: url.trim() || null,
                      text,
                    },
                  ],
                })
                .then((ok) => {
                  if (ok) setOpen(false);
                });
          }}
        >
          <Label className="grid gap-1">
            {editor.labels.url}
            <Input
              value={url}
              onChange={(event) => setUrl(event.target.value)}
            />
          </Label>
          <Label className="grid gap-1">
            {editor.labels.text}
            <Input
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </Label>
          <Button type="submit">{editor.labels.apply}</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
};
