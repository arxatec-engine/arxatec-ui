import { useRef } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/button";
import {
  assertWorkbookMedia,
  workbookMediaSize,
} from "../../engine/workbook/media.js";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
}

export const SpreadsheetImageControl = ({ sheet, selection }: Props) => {
  const editor = useSpreadsheetAdvanced();
  const input = useRef<HTMLInputElement>(null);
  const identity = editor?.identities.find((entry) => entry.id === sheet.id);
  if (!editor || !identity || editor.readOnly) return null;
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="h-auto min-w-28 flex-col gap-2 px-3 py-2"
        disabled={!selection}
        aria-label={editor.labels.image}
        onClick={() => input.current?.click()}
      >
        <ImagePlus className="size-5" aria-hidden />
        {editor.labels.imageShort ?? editor.labels.image}
      </Button>
      <input
        ref={input}
        className="hidden"
        aria-label={editor.labels.image}
        type="file"
        accept="image/png,image/jpeg"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file || !selection) return;
          if (file.size > 5 * 1024 * 1024) {
            editor.reportError(new Error("SPREADSHEET_MEDIA_LIMIT"));
            return;
          }
          void file
            .arrayBuffer()
            .then((buffer) => {
              const mediaId = crypto.randomUUID();
              const media = {
                id: mediaId,
                extension:
                  file.type === "image/png" || /\.png$/i.test(file.name)
                    ? ("png" as const)
                    : ("jpeg" as const),
                bytes: new Uint8Array(buffer),
              };
              assertWorkbookMedia(media);
              const size = workbookMediaSize(media);
              const scale = Math.min(1, 320 / size.width, 240 / size.height);
              return editor.apply({
                media: [media],
                operations: [
                  {
                    kind: "image_set",
                    image: {
                      ...editor.address(
                        identity,
                        selection.focus.row,
                        selection.focus.column,
                      ),
                      id: crypto.randomUUID(),
                      mediaId,
                      width: Math.max(1, Math.round(size.width * scale)),
                      height: Math.max(1, Math.round(size.height * scale)),
                      description: file.name.slice(0, 1000),
                    },
                  },
                ],
              });
            })
            .catch(editor.reportError);
        }}
      />
    </>
  );
};
