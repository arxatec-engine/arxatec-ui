import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/button";

import { FileXlsxDocumentEditor } from "./index";
import type { SpreadsheetEditorHandle } from "./types/editing";

const meta = {
  title: "FileView/XlsxDocumentEditor",
  component: FileXlsxDocumentEditor,
  args: { file: new File([], "Workbook.xlsx") },
  parameters: { layout: "fullscreen" },
  tags: ["autodocs"],
} satisfies Meta<typeof FileXlsxDocumentEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

function EditableWorkbook({
  advanced = false,
  readOnly = false,
  toolbarActions,
}: {
  advanced?: boolean;
  readOnly?: boolean;
  toolbarActions?: ReactNode;
}) {
  const editorRef = useRef<SpreadsheetEditorHandle>(null);
  const [file, setFile] = useState<File>();
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const source = advanced
      ? new URL("./fixtures/advanced.xlsx", import.meta.url)
      : new URL("./fixtures/budget.xlsx", import.meta.url);
    void fetch(source, {
      signal: controller.signal,
    })
      .then((response) => response.blob())
      .then((blob) => {
        if (!controller.signal.aborted)
          setFile(new File([blob], "Presupuesto.xlsx"));
      });
    return () => controller.abort();
  }, [advanced]);
  const save = async () => {
    if (!editorRef.current) return;
    setSaving(true);
    try {
      const bytes = await editorRef.current.save();
      setFile(new File([bytes], "Presupuesto.xlsx"));
      setNotice("Libro guardado y abierto de nuevo");
    } catch {
      setNotice("No se pudo guardar el libro");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <div className="flex shrink-0 items-center gap-3 border-b p-2">
        <Button
          disabled={readOnly || !ready || !revision || saving}
          onClick={() => void save()}
        >
          Guardar en memoria
        </Button>
        <span role="status">{notice}</span>
      </div>
      {file && (
        <FileXlsxDocumentEditor
          ref={editorRef}
          file={file}
          readOnly={readOnly}
          toolbarActions={toolbarActions}
          onReady={setReady}
          onChange={setRevision}
        />
      )}
    </div>
  );
}

export const BasicWorkbook: Story = { render: () => <EditableWorkbook /> };
export const AdvancedWorkbook: Story = {
  render: () => <EditableWorkbook advanced />,
};
export const AdvancedReadOnly: Story = {
  render: () => <EditableWorkbook advanced readOnly />,
};
export const ComposedReadingToolbar: Story = {
  render: () => (
    <EditableWorkbook
      advanced
      readOnly
      toolbarActions={
        <>
          <span className="px-2 text-xs text-muted-foreground">
            Modo lectura
          </span>
          <Button variant="ghost" size="sm">
            Acción del consumidor
          </Button>
        </>
      }
    />
  ),
};
export const UnsupportedWorkbook: Story = {
  args: { file: new File(["invalid"], "Libro.xlsx") },
};
