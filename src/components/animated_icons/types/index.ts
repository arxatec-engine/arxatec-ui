import type { HTMLAttributes } from "react";

import type { AnimatedIconHandle } from "../hooks/use_animated_icon";

export interface AnimatedIconProps extends HTMLAttributes<HTMLDivElement> {
  size?: number;
}

/**
 * Cada icono publica su handle con nombre propio: es lo que el consumidor tipa al
 * guardarse el `ref`. Todos son el mismo contrato (`startAnimation` / `stopAnimation`).
 */
export type AnimatedFolderIconHandle = AnimatedIconHandle;
export type AppWindowIconHandle = AnimatedIconHandle;
export type ArrowLeftIconHandle = AnimatedIconHandle;
export type ArrowRightIconHandle = AnimatedIconHandle;
export type AudioLinesIconHandle = AnimatedIconHandle;
export type BellIconHandle = AnimatedIconHandle;
export type BlocksIconHandle = AnimatedIconHandle;
export type BookOpenIconHandle = AnimatedIconHandle;
export type BookTextIconHandle = AnimatedIconHandle;
export type BriefcaseBusinessIconHandle = AnimatedIconHandle;
export type CalendarDaysIconHandle = AnimatedIconHandle;
export type ChartPieIconHandle = AnimatedIconHandle;
export type ChevronDownIconHandle = AnimatedIconHandle;
export type ChevronLeftIconHandle = AnimatedIconHandle;
export type ChevronRightIconHandle = AnimatedIconHandle;
export type CircleHelpIconHandle = AnimatedIconHandle;
export type Columns2IconHandle = AnimatedIconHandle;
export type CopyIconHandle = AnimatedIconHandle;
export type FileCheckIconHandle = AnimatedIconHandle;
export type FileCogIconHandle = AnimatedIconHandle;
export type FilePenLineIconHandle = AnimatedIconHandle;
export type FileTextIconHandle = AnimatedIconHandle;
export type FlagIconHandle = AnimatedIconHandle;
export type FolderClosedIconHandle = AnimatedIconHandle;
export type FolderOpenIconHandle = AnimatedIconHandle;
export type FolderPlusIconHandle = AnimatedIconHandle;
export type FoldersIconHandle = AnimatedIconHandle;
export type GitCompareArrowsIconHandle = AnimatedIconHandle;
export type GitForkIconHandle = AnimatedIconHandle;
export type GitMergeIconHandle = AnimatedIconHandle;
export type GripVerticalIconHandle = AnimatedIconHandle;
export type HammerIconHandle = AnimatedIconHandle;
export type HistoryIconHandle = AnimatedIconHandle;
export type LayersIconHandle = AnimatedIconHandle;
export type LayoutGridIconHandle = AnimatedIconHandle;
export type LayoutPanelTopIconHandle = AnimatedIconHandle;
export type LinkIconHandle = AnimatedIconHandle;
export type ListChecksIconHandle = AnimatedIconHandle;
export type LockIconHandle = AnimatedIconHandle;
export type LockOpenIconHandle = AnimatedIconHandle;
export type Maximize2IconHandle = AnimatedIconHandle;
export type MenuIconHandle = AnimatedIconHandle;
export type MessageCircleIconHandle = AnimatedIconHandle;
export type MessageSquareIconHandle = AnimatedIconHandle;
export type MessageSquareMoreIconHandle = AnimatedIconHandle;
export type MessagesSquareIconHandle = AnimatedIconHandle;
export type Minimize2IconHandle = AnimatedIconHandle;
export type PanelBottomIconHandle = AnimatedIconHandle;
export type PanelLeftCloseIconHandle = AnimatedIconHandle;
export type PanelLeftOpenIconHandle = AnimatedIconHandle;
export type PanelRightIconHandle = AnimatedIconHandle;
export type PanelsTopLeftIconHandle = AnimatedIconHandle;
export type PencilIconHandle = AnimatedIconHandle;
export type PinIconHandle = AnimatedIconHandle;
export type PinOffIconHandle = AnimatedIconHandle;
export type PlusIconHandle = AnimatedIconHandle;
export type PuzzleIconHandle = AnimatedIconHandle;
export type ScaleIconHandle = AnimatedIconHandle;
export type ScanTextIconHandle = AnimatedIconHandle;
export type SearchIconHandle = AnimatedIconHandle;
export type SettingsIconHandle = AnimatedIconHandle;
export type ShrinkIconHandle = AnimatedIconHandle;
export type SlidersHorizontalIconHandle = AnimatedIconHandle;
export type SparklesIconHandle = AnimatedIconHandle;
export type SquarePenIconHandle = AnimatedIconHandle;
export type StarIconHandle = AnimatedIconHandle;
export type TimerIconHandle = AnimatedIconHandle;
export type UngroupIconHandle = AnimatedIconHandle;
export type UsersIconHandle = AnimatedIconHandle;
export type UsersRoundIconHandle = AnimatedIconHandle;
export type XIconHandle = AnimatedIconHandle;
