import { useMemo } from "react";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { WorkbookChart } from "../../engine/domain/types.js";
import { spreadsheetChartScene } from "../../utilities/charts/scene";

interface Props {
  chart: WorkbookChart;
}

export const SpreadsheetChartSurface = ({ chart }: Props) => {
  const editor = useSpreadsheetAdvanced();
  const scene = useMemo(
    () => (editor ? spreadsheetChartScene(chart, editor.workbook) : null),
    [chart, editor],
  );
  if (!scene) return null;
  return (
    <div className="flex h-full flex-col overflow-hidden bg-background text-foreground">
      <div
        className="shrink-0 truncate px-3 py-1 text-center text-sm font-medium"
        title={chart.title}
      >
        {chart.title}
      </div>
      <svg
        viewBox="0 0 480 250"
        className="min-h-0 w-full flex-1"
        role="img"
        aria-label={chart.title}
      >
        <title>{chart.title}</title>
        {chart.type !== "pie" && (
          <path
            d="M45 30 V220 H455"
            fill="none"
            stroke="currentColor"
            strokeOpacity=".4"
          />
        )}
        {scene.paths.map((path, index) => (
          <path
            key={index}
            d={path.path}
            fill={path.fill ? path.color : "none"}
            fillOpacity={path.opacity ?? 1}
            stroke={path.fill ? "none" : path.color}
            strokeWidth="2"
          >
            <title>{path.name}</title>
          </path>
        ))}
        {chart.type !== "pie" &&
          scene.labels
            .filter(
              (_, index) =>
                index % Math.max(1, Math.ceil(scene.labels.length / 7)) === 0,
            )
            .map((label, index) => (
              <text
                key={index}
                x={
                  45 +
                  ((index * Math.max(1, Math.ceil(scene.labels.length / 7)) +
                    0.5) /
                    Math.max(1, scene.labels.length)) *
                    410
                }
                y="238"
                textAnchor="middle"
                fill="currentColor"
                fontSize="10"
              >
                {label.slice(0, 16)}
              </text>
            ))}
        {chart.type !== "pie" && (
          <>
            <text
              x="40"
              y="35"
              textAnchor="end"
              fill="currentColor"
              fontSize="10"
            >
              {scene.maximum.toPrecision(3)}
            </text>
            <text
              x="40"
              y="220"
              textAnchor="end"
              fill="currentColor"
              fontSize="10"
            >
              {scene.minimum.toPrecision(3)}
            </text>
          </>
        )}
      </svg>
      <div className="flex h-6 shrink-0 gap-3 overflow-auto px-2 text-[10px]">
        {scene.series.map((series, index) => (
          <span key={index} className="inline-flex shrink-0 items-center gap-1">
            <i className="size-2" style={{ backgroundColor: series.color }} />
            {series.name}
          </span>
        ))}
      </div>
    </div>
  );
};
