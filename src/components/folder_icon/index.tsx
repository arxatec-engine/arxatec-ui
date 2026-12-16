import type { SVGProps } from "react";
import { cn } from "../../utilities/class";
import {
  FOLDER_BACK,
  FOLDER_BACK_SHADE,
  FOLDER_BODY,
  FOLDER_FRONT,
  FOLDER_FRONT_LIGHT,
  FOLDER_VARIANT,
  MARK_COLOR,
  MARKS,
  type FolderVariant,
} from "./constants";

export interface FolderIconProps extends SVGProps<SVGSVGElement> {
  variant?: FolderVariant;
}

export const FolderIcon = ({
  className = "size-4",
  variant = FOLDER_VARIANT.DEFAULT,
  ...props
}: FolderIconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={cn("shrink-0 text-primary", className)}
    {...props}
  >
    <path d={FOLDER_BODY} fill="currentColor" />
    <path d={FOLDER_BACK} {...FOLDER_BACK_SHADE} />
    <path d={FOLDER_FRONT} {...FOLDER_FRONT_LIGHT} />
    <g fill={MARK_COLOR} opacity="0.95">
      {MARKS[variant]}
    </g>
  </svg>
);

export {
  FOLDER_BACK,
  FOLDER_BODY,
  FOLDER_FRONT,
  FOLDER_VARIANT,
} from "./constants";
export type { FolderVariant } from "./constants";
