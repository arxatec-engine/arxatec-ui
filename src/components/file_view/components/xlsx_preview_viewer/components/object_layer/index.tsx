import { useState } from "react";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/button";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type {
  WorkbookChart,
  WorkbookPivot,
} from "../../engine/domain/types.js";
import type { SpreadsheetGridLayout, SpreadsheetSheet } from "../../types";
import {
  spreadsheetObjectPosition,
  spreadsheetObjectVisible,
} from "../../utilities/objects/geometry";
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from "../../constants/grid";
import { SpreadsheetObjectFrame } from "../object_frame";
import { SpreadsheetImageSurface } from "../image_surface";
import { SpreadsheetChartSurface } from "../chart_surface";
import { SpreadsheetChartControl } from "../chart_control";
import { SpreadsheetPivotControl } from "../pivot_control";

interface Props {
  sheet: SpreadsheetSheet;
  layout: SpreadsheetGridLayout;
  scale: number;
}

export const SpreadsheetObjectLayer = ({ sheet, layout, scale }: Props) => {
  const editor = useSpreadsheetAdvanced();
  const [chart, setChart] = useState<WorkbookChart>();
  const [pivot, setPivot] = useState<WorkbookPivot>();
  const [selected, setSelected] = useState<string>();
  const identity = editor?.identities.find((entry) => entry.id === sheet.id);
  if (!editor || !identity) return null;
  return (
    <>
      {editor.objects.images
        .filter((image) => image.sheetId === sheet.id)
        .map((image) => {
          const base = spreadsheetObjectPosition(image, identity, layout);
          const position = base
            ? {
                left: base.left + (image.offsetX ?? 0) * scale,
                top: base.top + (image.offsetY ?? 0) * scale,
              }
            : null;
          if (
            !position ||
            !spreadsheetObjectVisible(position, image, { layout, scale })
          )
            return null;
          return (
            <SpreadsheetObjectFrame
              key={image.id}
              object={image}
              selection={{
                selected: selected === image.id,
                onSelect: () => setSelected(image.id),
                onDeselect: () => setSelected(undefined),
              }}
              left={position.left / scale}
              top={position.top / scale}
              layout={layout}
              scale={scale}
            >
              <SpreadsheetImageSurface
                image={image}
                src={editor.media[image.mediaId]}
              />
            </SpreadsheetObjectFrame>
          );
        })}
      {editor.objects.charts
        .filter((chart) => chart.sheetId === sheet.id)
        .map((chart) => {
          const position = spreadsheetObjectPosition(chart, identity, layout);
          if (
            !position ||
            !spreadsheetObjectVisible(position, chart, { layout, scale })
          )
            return null;
          return (
            <SpreadsheetObjectFrame
              key={chart.id}
              object={chart}
              selection={{
                selected: selected === chart.id,
                onSelect: () => setSelected(chart.id),
                onDeselect: () => setSelected(undefined),
              }}
              left={position.left / scale}
              top={position.top / scale}
              layout={layout}
              scale={scale}
              onEdit={editor.readOnly ? undefined : () => setChart(chart)}
            >
              <SpreadsheetChartSurface chart={chart} />
            </SpreadsheetObjectFrame>
          );
        })}
      {!editor.readOnly &&
        editor.objects.pivots
          .filter((pivot) => pivot.target.sheetId === sheet.id)
          .map((pivot) => {
            const position = spreadsheetObjectPosition(
              pivot.target,
              identity,
              layout,
            );
            return (
              position && (
                <Button
                  key={pivot.id}
                  variant="outline"
                  size="icon"
                  className="absolute z-20 size-6"
                  aria-label={`${editor.labels.editObject}: ${pivot.name}`}
                  style={{
                    left: ROW_HEADER_WIDTH + position.left,
                    top: HEADER_HEIGHT + position.top,
                  }}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => setPivot(pivot)}
                >
                  <Settings2 className="size-3" />
                </Button>
              )
            );
          })}
      {chart && (
        <SpreadsheetChartControl
          key={chart.id}
          sheet={sheet}
          selection={null}
          chart={chart}
          onClose={() => setChart(undefined)}
        />
      )}
      {pivot && (
        <SpreadsheetPivotControl
          key={pivot.id}
          sheet={sheet}
          selection={null}
          pivot={pivot}
          onClose={() => setPivot(undefined)}
        />
      )}
    </>
  );
};
