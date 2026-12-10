import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/tabs";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { useSpreadsheetEditing } from "../../contexts/editing";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { SpreadsheetAdvancedToolbar } from "../advanced_toolbar";
import { SpreadsheetFormatToolbar } from "../format_toolbar";
import { SpreadsheetLayoutToolbar } from "../layout_toolbar";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
}

export const SpreadsheetRibbon = (props: Props) => {
  const editor = useSpreadsheetEditing();
  const advanced = useSpreadsheetAdvanced();
  if (!editor) return null;
  return (
    <Tabs
      defaultValue="home"
      className="shrink-0 gap-0 border-b bg-muted/10"
      data-slot="spreadsheet-ribbon"
    >
      <div className="overflow-x-auto border-b px-3">
        <TabsList
          aria-label={editor.labels.ribbon ?? "Spreadsheet tools"}
          className="h-10 gap-1 rounded-none bg-transparent p-0"
        >
          <TabsTrigger
            value="home"
            className="rounded-none px-4 data-[state=active]:border-b-primary data-[state=active]:shadow-none"
          >
            {editor.labels.home ?? "Home"}
          </TabsTrigger>
          {advanced && (
            <TabsTrigger
              value="insert"
              className="rounded-none px-4 data-[state=active]:border-b-primary data-[state=active]:shadow-none"
            >
              {editor.labels.insert ?? "Insert"}
            </TabsTrigger>
          )}
          <TabsTrigger
            value="data"
            className="rounded-none px-4 data-[state=active]:border-b-primary data-[state=active]:shadow-none"
          >
            {editor.labels.data ?? "Data"}
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="home" className="min-w-0 overflow-x-auto">
        <SpreadsheetFormatToolbar {...props} />
      </TabsContent>
      {advanced && (
        <TabsContent value="insert" className="min-w-0 overflow-x-auto">
          <SpreadsheetAdvancedToolbar {...props} />
        </TabsContent>
      )}
      <TabsContent value="data" className="min-w-0 overflow-x-auto">
        <SpreadsheetLayoutToolbar {...props} />
      </TabsContent>
    </Tabs>
  );
};
