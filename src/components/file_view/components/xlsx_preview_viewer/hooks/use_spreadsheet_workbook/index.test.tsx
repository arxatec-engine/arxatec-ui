import { Blob as NodeBlob, File as NodeFile } from "node:buffer";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FileXlsxPreviewViewer } from "../../index";
import type { SpreadsheetWorkbook } from "../../types";
import { readWorkbook } from "../../utilities/read_workbook";
import { useSpreadsheetWorkbook } from "./index";

vi.mock("../../utilities/read_workbook", () => ({ readWorkbook: vi.fn() }));

const firstUrl = "https://files.example.test/book.xlsx?signature=first";
const secondUrl = "https://files.example.test/book.xlsx?signature=second";
const bytes = Uint8Array.from([80, 75, 3, 4]);
const updatedBytes = Uint8Array.from([80, 75, 3, 5]);
const makeBook = (text: string): SpreadsheetWorkbook => ({
  basic: false,
  sheets: ["Datos", "Segunda"].map((name) => ({
    name,
    cells: { "0:0": { text, style: {} } },
    rowCount: 1,
    columnCount: 1,
    rows: {},
    columns: {},
    merges: [],
    defaultRowHeight: 20,
    defaultColumnWidth: 96,
  })),
});
const firstBook = makeBook("Primero");
const updatedBook = makeBook("Actualizado");
const originalFile = globalThis.File;
const originalBlob = globalThis.Blob;
const response = (body: Uint8Array) => new Response(body);
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

beforeEach(() => {
  vi.stubGlobal("File", NodeFile);
  vi.stubGlobal("Blob", NodeBlob);
  vi.spyOn(globalThis, "fetch").mockReset();
  vi.mocked(readWorkbook)
    .mockReset()
    .mockImplementation(async (buffer) =>
      new Uint8Array(buffer)[3] === 5 ? updatedBook : firstBook,
    );
});

afterEach(() => {
  vi.stubGlobal("File", originalFile);
  vi.stubGlobal("Blob", originalBlob);
  vi.restoreAllMocks();
});

describe("useSpreadsheetWorkbook source identity", () => {
  it("reuses the workbook when a renewed URL returns the same bytes", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(bytes))
      .mockResolvedValueOnce(response(bytes));
    const props = {
      url: firstUrl,
      fileName: "Libro.xlsx",
      sourceId: "workspace:file",
    };
    const { result, rerender } = renderHook(useSpreadsheetWorkbook, {
      initialProps: props,
    });
    await waitFor(() => expect(result.current.workbook).toBe(firstBook));

    rerender({ ...props, url: secondUrl });
    expect(result.current.workbook).toBe(firstBook);
    const pending = result.current;
    await waitFor(() => expect(result.current).not.toBe(pending));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.current.workbook).toBe(firstBook);
    expect(readWorkbook).toHaveBeenCalledOnce();
  });

  it("loads changed bytes from a renewed URL for the same identity", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(bytes))
      .mockResolvedValueOnce(response(updatedBytes));
    const props = {
      url: firstUrl,
      fileName: "Libro.xlsx",
      sourceId: "workspace:file",
    };
    const { result, rerender } = renderHook(useSpreadsheetWorkbook, {
      initialProps: props,
    });
    await waitFor(() => expect(result.current.workbook).toBe(firstBook));

    rerender({ ...props, url: secondUrl });
    await waitFor(() => expect(result.current.workbook).toBe(updatedBook));
    expect(readWorkbook).toHaveBeenCalledTimes(2);
  });

  it("checks the same URL again for a new revision, updating only when bytes change", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(bytes))
      .mockResolvedValueOnce(response(bytes))
      .mockResolvedValueOnce(response(updatedBytes));
    const props = {
      url: firstUrl,
      fileName: "Libro.xlsx",
      sourceId: "workspace:file",
      revision: "1",
    };
    const { result, rerender } = renderHook(useSpreadsheetWorkbook, {
      initialProps: props,
    });
    await waitFor(() => expect(result.current.workbook).toBe(firstBook));

    rerender({ ...props, revision: "2" });
    const pending = result.current;
    await waitFor(() => expect(result.current).not.toBe(pending));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.current.workbook).toBe(firstBook);
    rerender({ ...props, revision: "3" });
    await waitFor(() => expect(result.current.workbook).toBe(updatedBook));
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
      firstUrl,
      firstUrl,
      firstUrl,
    ]);
    expect(readWorkbook).toHaveBeenCalledTimes(2);
  });

  it("hides a previous identity and discards an aborted response arriving late", async () => {
    const oldRequest = deferred<Response>();
    const newRequest = deferred<Response>();
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(bytes))
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise);
    const props = {
      url: firstUrl,
      fileName: "Libro.xlsx",
      sourceId: "workspace:first",
    };
    const { result, rerender } = renderHook(useSpreadsheetWorkbook, {
      initialProps: props,
    });
    await waitFor(() => expect(result.current.workbook).toBe(firstBook));

    rerender({ ...props, url: secondUrl });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const oldSignal = vi.mocked(fetch).mock.calls[1][1]?.signal as AbortSignal;
    rerender({ ...props, url: firstUrl, sourceId: "workspace:second" });
    expect(oldSignal.aborted).toBe(true);
    expect(result.current.workbook).toBeUndefined();
    expect(result.current.loading).toBe(true);
    await act(async () => newRequest.resolve(response(updatedBytes)));
    await waitFor(() => expect(result.current.workbook).toBe(updatedBook));
    await act(async () => oldRequest.resolve(response(bytes)));
    expect(result.current.workbook).toBe(updatedBook);
    expect(readWorkbook).toHaveBeenCalledTimes(2);
  });

  it("does not restore authorized data after the source reports an error", async () => {
    const nextRequest = deferred<Response>();
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(bytes))
      .mockReturnValueOnce(nextRequest.promise);
    const props = {
      url: firstUrl,
      fileName: "Libro.xlsx",
      sourceId: "workspace:file",
      isError: false,
    };
    const { result, rerender } = renderHook(useSpreadsheetWorkbook, {
      initialProps: props,
    });
    await waitFor(() => expect(result.current.workbook).toBe(firstBook));

    rerender({ ...props, isError: true });
    expect(result.current.error).toBeTruthy();
    expect(result.current.workbook).toBeUndefined();
    rerender(props);
    expect(result.current.workbook).toBeUndefined();
    expect(result.current.loading).toBe(true);
    await act(async () => nextRequest.resolve(response(bytes)));
    await waitFor(() => expect(result.current.workbook).toBe(firstBook));
    expect(readWorkbook).toHaveBeenCalledTimes(2);
  });

  it("removes the previously visible workbook after a renewed URL returns 403", async () => {
    const denied = deferred<Response>();
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(bytes))
      .mockReturnValueOnce(denied.promise);
    const props = {
      url: firstUrl,
      fileName: "Libro.xlsx",
      sourceId: "workspace:file",
    };
    const { rerender } = render(<FileXlsxPreviewViewer {...props} />);
    await screen.findByRole("grid", { name: "Datos" });
    rerender(<FileXlsxPreviewViewer {...props} url={secondUrl} />);
    expect(screen.getByRole("grid", { name: "Datos" })).toBeInTheDocument();
    await act(async () =>
      denied.resolve(new Response("denied", { status: 403 })),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("HTTP 403");
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it("keeps the active sheet and zoom when a signed URL rotates with unchanged bytes", async () => {
    const renewed = deferred<Response>();
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(bytes))
      .mockReturnValueOnce(renewed.promise);
    const props = {
      url: firstUrl,
      fileName: "Libro.xlsx",
      sourceId: "workspace:file",
    };
    const { container, rerender } = render(
      <FileXlsxPreviewViewer {...props} />,
    );
    await screen.findByRole("grid", { name: "Datos" });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Segunda" }), {
      button: 0,
    });
    await screen.findByRole("grid", { name: "Segunda" });
    fireEvent.click(screen.getByRole("button", { name: "Aumentar zoom" }));
    const workspace = container.querySelector(
      '[data-slot="spreadsheet-workspace"]',
    );

    rerender(<FileXlsxPreviewViewer {...props} url={secondUrl} />);
    await act(async () => renewed.resolve(response(bytes)));
    expect(screen.getByRole("grid", { name: "Segunda" })).toBeInTheDocument();
    expect(screen.getByText("120%")).toBeInTheDocument();
    expect(container.querySelector('[data-slot="spreadsheet-workspace"]')).toBe(
      workspace,
    );
    expect(readWorkbook).toHaveBeenCalledOnce();
  });
});
