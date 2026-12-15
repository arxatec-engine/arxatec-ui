import { beforeAll, describe, expect, it } from "vitest";
import JSZip from "jszip";

import { openSpreadsheet, WORKBOOK_LIMITS } from "../index.js";
import type { WorkbookImage } from "../domain/types.js";
import { pngFixture, workbookFixture } from "./fixtures";

beforeAll(async () => {
  await import("../formulas/runtime.js");
});

describe("materializable image budgets", () => {
  it("checks original media parts even when no drawing references them", async () => {
    const zip = await JSZip.loadAsync(await workbookFixture());
    for (let index = 0; index < 40; index++)
      zip.file(`xl/media/orphan-${index}.png`, pngFixture().bytes);
    const accepted = await openSpreadsheet(
      await zip.generateAsync({ type: "uint8array" }),
    );
    accepted.destroy();
    zip.file("xl/media/orphan-40.png", pngFixture().bytes);
    await expect(
      openSpreadsheet(await zip.generateAsync({ type: "uint8array" })),
    ).rejects.toThrow("SPREADSHEET_IMAGE_LIMIT");
  });
  it("rejects a 41st media part atomically and permits replacing a part", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    try {
      const address = engine.address(engine.sheets[0].id, 0, 0);
      const image = (index: number): WorkbookImage => ({
        ...address,
        id: `image-${index}`,
        mediaId: `media-${index}`,
        width: 20,
        height: 20,
        description: "Pixel",
      });
      const media = Array.from({ length: 41 }, (_, index) => ({
        ...pngFixture(),
        id: `media-${index}`,
      }));
      engine.applyWithMedia(
        {
          id: "forty-images",
          operations: media.slice(0, 40).map((_, index) => ({
            kind: "image_set",
            image: image(index),
          })),
        },
        media.slice(0, 40),
      );
      const revision = engine.revision;
      expect(() =>
        engine.applyWithMedia(
          {
            id: "too-many",
            operations: [
              { kind: "cell", address, input: "must roll back" },
              { kind: "image_set", image: image(40) },
            ],
          },
          [media[40]],
        ),
      ).toThrow("SPREADSHEET_IMAGE_LIMIT");
      expect(engine.revision).toBe(revision);
      expect(engine.getCell(address).value).toBe("Item");
      expect(engine.getMedia("media-40")).toBeUndefined();
      engine.applyWithMedia(
        {
          id: "replace-part",
          operations: [
            { kind: "image_remove", id: "image-0" },
            { kind: "image_set", image: image(40) },
          ],
        },
        [media[40]],
      );
      const bytes = await engine.export();
      const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
      expect(
        Object.keys(zip.files).filter((name) =>
          /^xl\/media\/[^/]+$/.test(name),
        ),
      ).toHaveLength(40);
      const reopened = await openSpreadsheet(bytes);
      try {
        expect(reopened.objects.images).toHaveLength(40);
      } finally {
        reopened.destroy();
      }
    } finally {
      engine.destroy();
    }
  });

  it("counts the bytes of distinct active parts and keeps the accepted boundary", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    try {
      const address = engine.address(engine.sheets[0].id, 0, 0);
      const sizes = [
        ...Array.from({ length: 6 }, () => WORKBOOK_LIMITS.mediaBytes),
        2 * 1024 * 1024,
      ];
      const media = sizes.map((size, index) => {
        const bytes = new Uint8Array(size);
        bytes.set(pngFixture().bytes);
        return { ...pngFixture(), id: `large-${index}`, bytes };
      });
      engine.applyWithMedia(
        {
          id: "exact-media-budget",
          operations: media.map((part, index) => ({
            kind: "image_set",
            image: {
              ...address,
              id: `large-image-${index}`,
              mediaId: part.id,
              width: 20,
              height: 20,
              description: "Padded PNG",
            },
          })),
        },
        media,
      );
      const extra = { ...pngFixture(), id: "over-budget" };
      expect(() =>
        engine.applyWithMedia(
          {
            id: "over-media-budget",
            operations: [
              {
                kind: "image_set",
                image: {
                  ...address,
                  id: "extra",
                  mediaId: extra.id,
                  width: 20,
                  height: 20,
                  description: "Extra",
                },
              },
            ],
          },
          [extra],
        ),
      ).toThrow("SPREADSHEET_IMAGE_LIMIT");
      expect(engine.objects.images).toHaveLength(7);
      expect(engine.getMedia(extra.id)).toBeUndefined();
    } finally {
      engine.destroy();
    }
  });
});
