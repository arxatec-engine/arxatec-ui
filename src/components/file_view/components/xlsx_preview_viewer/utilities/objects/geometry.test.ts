import { describe, expect, it } from "vitest";
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from "../../constants/grid";
import { spreadsheetObjectVisible } from "./geometry";

describe("spreadsheet object visibility", () => {
  const viewport = {
    layout: {
      virtualRows: [
        {
          key: 0,
          index: 0,
          start: HEADER_HEIGHT,
          end: HEADER_HEIGHT + 20,
          size: 20,
          lane: 0,
        },
      ],
      virtualColumns: [
        {
          key: 0,
          index: 0,
          start: ROW_HEADER_WIDTH,
          end: ROW_HEADER_WIDTH + 80,
          size: 80,
          lane: 0,
        },
      ],
    },
    scale: 1,
  };

  it("keeps a small image anchored to the first row and column visible", () => {
    expect(
      spreadsheetObjectVisible(
        { left: 0, top: 0 },
        { width: 10, height: 10 },
        viewport,
      ),
    ).toBe(true);
  });

  it("uses the scaled object bounds when a partially visible object enters the viewport", () => {
    const scrolled = {
      ...viewport,
      layout: {
        ...viewport.layout,
        virtualRows: [
          {
            key: 10,
            index: 10,
            start: HEADER_HEIGHT + 200,
            end: HEADER_HEIGHT + 220,
            size: 20,
            lane: 0,
          },
        ],
      },
      scale: 2,
    };
    expect(
      spreadsheetObjectVisible(
        { left: 0, top: 180 },
        { width: 10, height: 11 },
        scrolled,
      ),
    ).toBe(true);
    expect(
      spreadsheetObjectVisible(
        { left: 0, top: 170 },
        { width: 10, height: 10 },
        scrolled,
      ),
    ).toBe(false);
    expect(
      spreadsheetObjectVisible(
        { left: 200, top: 200 },
        { width: 10, height: 10 },
        scrolled,
      ),
    ).toBe(false);
  });
});
