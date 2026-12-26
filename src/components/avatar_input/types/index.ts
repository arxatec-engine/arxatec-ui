import type { ImageCropLabels } from "../../image_crop_dialog";

export interface AvatarInputLabels {
  optional: string;
  add: string;
  change: string;
  remove: string;
  previewAlt: string;
  invalidType: string;
  tooLarge: string;
  crop?: Partial<ImageCropLabels>;
}
