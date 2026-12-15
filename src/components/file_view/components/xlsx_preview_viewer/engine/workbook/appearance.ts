import type { Cell, Color } from "exceljs";
import type { CellAppearance } from "../domain/view.js";

const OFFICE_THEME = [
  "FFFFFF",
  "000000",
  "E7E6E6",
  "44546A",
  "4472C4",
  "ED7D31",
  "A5A5A5",
  "FFC000",
  "5B9BD5",
  "70AD47",
  "0563C1",
  "954F72",
];

function colorValue(
  color: (Partial<Color> & { tint?: number; indexed?: number }) | undefined,
  theme: string[],
): string | undefined {
  if (!color) return undefined;
  const raw =
    color.argb?.slice(-6) ??
    (color.theme !== undefined ? theme[color.theme] : undefined) ??
    (color.indexed === 64
      ? "000000"
      : color.indexed === 65
        ? "FFFFFF"
        : undefined);
  if (!raw || !/^[\da-f]{6}$/i.test(raw)) return undefined;
  const tint = Math.max(-1, Math.min(1, color.tint ?? 0));
  const channels = raw.match(/../g)!.map((hex) => {
    const value = Number.parseInt(hex, 16);
    return Math.round(
      tint < 0 ? value * (1 + tint) : value + (255 - value) * tint,
    );
  });
  return `rgb(${channels.join(", ")})`;
}

export function cellStyle(cell: Cell, theme: string[]): CellAppearance {
  const { font, fill, alignment, border } = cell;
  const style: CellAppearance = {};
  if (font) {
    if (font.name)
      style.fontFamily = `"${font.name.replace(/["\\]/g, "")}", Arial, sans-serif`;
    if (font.size) style.fontSize = `${font.size}pt`;
    if (font.bold) style.fontWeight = 700;
    if (font.italic) style.fontStyle = "italic";
    style.color = colorValue(font.color, theme);
    const decorations = [
      font.underline ? "underline" : "",
      font.strike ? "line-through" : "",
    ].filter(Boolean);
    if (decorations.length) style.textDecoration = decorations.join(" ");
  }
  if (fill?.type === "pattern" && fill.pattern !== "none") {
    style.backgroundColor = colorValue(fill.fgColor ?? fill.bgColor, theme);
  }
  if (alignment) {
    const horizontal = alignment.horizontal;
    if (
      horizontal === "left" ||
      horizontal === "center" ||
      horizontal === "right" ||
      horizontal === "justify"
    )
      style.textAlign = horizontal;
    if (alignment.wrapText) style.whiteSpace = "pre-wrap";
    if (alignment.indent) style.paddingLeft = 6 + alignment.indent * 8;
    style.alignItems =
      alignment.vertical === "top"
        ? "flex-start"
        : alignment.vertical === "middle"
          ? "center"
          : "flex-end";
  }
  for (const side of ["top", "bottom", "left", "right"] as const) {
    const edge = border?.[side];
    if (!edge?.style) continue;
    const width =
      edge.style === "thick"
        ? 3
        : edge.style.startsWith("medium") || edge.style === "double"
          ? 2
          : 1;
    const line =
      edge.style === "double"
        ? "double"
        : edge.style === "dotted" || edge.style === "hair"
          ? "dotted"
          : /dash/i.test(edge.style)
            ? "dashed"
            : "solid";
    const value = `${width}px ${line} ${colorValue(edge.color, theme) ?? "#000000"}`;
    if (side === "top") style.borderTop = value;
    if (side === "bottom") style.borderBottom = value;
    if (side === "left") style.borderLeft = value;
    if (side === "right") style.borderRight = value;
  }
  return style;
}

export function readWorkbookTheme(themes: unknown): string[] {
  const theme = [...OFFICE_THEME];
  const themeXml =
    themes && typeof themes === "object" && "theme1" in themes
      ? themes.theme1
      : undefined;
  if (typeof themeXml === "string") {
    const scheme =
      /<(?:\w+:)?clrScheme\b[^>]*>([\s\S]*?)<\/(?:\w+:)?clrScheme>/.exec(
        themeXml,
      )?.[1];
    if (scheme) {
      const order = [
        "lt1",
        "dk1",
        "lt2",
        "dk2",
        "accent1",
        "accent2",
        "accent3",
        "accent4",
        "accent5",
        "accent6",
        "hlink",
        "folHlink",
      ];
      order.forEach((name, index) => {
        const part = new RegExp(
          `<(?:\\w+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${name}>`,
        ).exec(scheme)?.[1];
        const value = part && /(?:lastClr|val)="([\da-f]{6})"/i.exec(part)?.[1];
        if (value) theme[index] = value;
      });
    }
  }
  return theme;
}
