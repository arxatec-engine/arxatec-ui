import type { WorkbookImage } from "../../engine/domain/types.js";

interface Props {
  image: WorkbookImage;
  src?: string;
}

export const SpreadsheetImageSurface = ({ image, src }: Props) => {
  const crop = image.crop ?? { left: 0, top: 0, right: 0, bottom: 0 };
  const width = 1 - crop.left - crop.right;
  const height = 1 - crop.top - crop.bottom;
  return (
    <div
      className="relative size-full overflow-hidden"
      data-slot="spreadsheet-image-surface"
    >
      <img
        src={src}
        alt={image.description}
        draggable={false}
        className="absolute max-w-none"
        style={{
          left: `${(-crop.left / width) * 100}%`,
          top: `${(-crop.top / height) * 100}%`,
          width: `${100 / width}%`,
          height: `${100 / height}%`,
        }}
      />
    </div>
  );
};
