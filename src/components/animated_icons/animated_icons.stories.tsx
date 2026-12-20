import type { Meta, StoryObj } from "@storybook/react-vite";
import { MapPin } from "lucide-react";

import { cn } from "@/utilities/index";

import * as icons from "./index";

const galleryIcons = [
  icons.AnimatedFolderIcon,
  icons.AppWindowIcon,
  icons.ArrowLeftIcon,
  icons.ArrowRightIcon,
  icons.AudioLinesIcon,
  icons.BellIcon,
  icons.BlocksIcon,
  icons.BookOpenIcon,
  icons.BookTextIcon,
  icons.BriefcaseBusinessIcon,
  icons.CalendarDaysIcon,
  icons.ChartPieIcon,
  icons.ChevronDownIcon,
  icons.ChevronLeftIcon,
  icons.ChevronRightIcon,
  icons.CircleHelpIcon,
  icons.Columns2Icon,
  icons.CopyIcon,
  icons.FileCheckIcon,
  icons.FileCogIcon,
  icons.FilePenLineIcon,
  icons.FileTextIcon,
  icons.FlagIcon,
  icons.FolderClosedIcon,
  icons.FolderOpenIcon,
  icons.FolderPlusIcon,
  icons.FoldersIcon,
  icons.GitCompareArrowsIcon,
  icons.GitForkIcon,
  icons.GitMergeIcon,
  icons.GripVerticalIcon,
  icons.HammerIcon,
  icons.HistoryIcon,
  icons.LayersIcon,
  icons.LayoutGridIcon,
  icons.LayoutPanelTopIcon,
  icons.LinkIcon,
  icons.ListChecksIcon,
  icons.LockIcon,
  icons.LockOpenIcon,
  icons.Maximize2Icon,
  icons.MenuIcon,
  icons.MessageCircleIcon,
  icons.MessageSquareIcon,
  icons.MessageSquareMoreIcon,
  icons.MessagesSquareIcon,
  icons.Minimize2Icon,
  icons.PanelBottomIcon,
  icons.PanelLeftCloseIcon,
  icons.PanelLeftOpenIcon,
  icons.PanelRightIcon,
  icons.PanelsTopLeftIcon,
  icons.PencilIcon,
  icons.PinIcon,
  icons.PinOffIcon,
  icons.PlusIcon,
  icons.PuzzleIcon,
  icons.ScaleIcon,
  icons.ScanTextIcon,
  icons.SearchIcon,
  icons.SettingsIcon,
  icons.ShrinkIcon,
  icons.SlidersHorizontalIcon,
  icons.SparklesIcon,
  icons.SquarePenIcon,
  icons.StarIcon,
  icons.TimerIcon,
  icons.UngroupIcon,
  icons.UsersIcon,
  icons.UsersRoundIcon,
  icons.XIcon,
];

const destinations = [
  { label: "Expedientes", icon: icons.LayersIcon },
  { label: "Nueva consulta", icon: icons.SquarePenIcon },
  { label: "Mis consultas", icon: icons.MessagesSquareIcon },
  { label: "Proyectos", icon: icons.FolderClosedIcon },
  { label: "Habilidades", icon: icons.PuzzleIcon },
  { label: "Calendario", icon: icons.CalendarDaysIcon },
  { label: "Control de tiempo", icon: icons.TimerIcon },
  { label: "Configuración", icon: icons.SettingsIcon },
];

type AnimatedIconsStoryArgs = {
  gap?: string;
  classNameFila?: string;
};

const meta = {
  title: "Components/AnimatedIcons",
  parameters: { layout: "centered" },
  tags: ["autodocs"],
  argTypes: {
    gap: {
      control: "text",
      description: "Clase gap del contenedor (ej. gap-6)",
    },
    classNameFila: {
      control: "text",
      description: "Clases del contenedor flex",
    },
  },
} satisfies Meta<AnimatedIconsStoryArgs>;

export default meta;

type Story = StoryObj<AnimatedIconsStoryArgs>;

export const Galeria: Story = {
  args: {
    gap: "gap-6",
    classNameFila:
      "flex max-w-lg flex-wrap items-center justify-center text-foreground",
  },
  render: ({ gap, classNameFila }) => (
    <div className={cn(classNameFila, gap)}>
      {galleryIcons.map((Icon) => (
        <Icon
          key={Icon.displayName}
          role="img"
          aria-label={Icon.displayName}
          title={Icon.displayName}
        />
      ))}
    </div>
  ),
};

interface IconButtonProps {
  label: string;
  icon: typeof icons.TimerIcon;
  compact?: boolean;
}

function IconButton({ label, icon: Icon, compact }: IconButtonProps) {
  const { iconRef, ...animationHandlers } = icons.useAnimatedIcon();

  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-lg text-sm text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring",
        compact ? "size-8 justify-center" : "px-2.5",
      )}
      {...animationHandlers}
    >
      <Icon ref={iconRef} size={16} aria-hidden="true" />
      {compact ? null : label}
    </button>
  );
}

export const Controlado: Story = {
  render: () => <IconButton label="Buscar" icon={icons.SearchIcon} />,
};

export const Navegacion: Story = {
  render: () => (
    <div className="flex items-start gap-4">
      <nav
        aria-label="Navegación lateral"
        className="flex flex-col gap-1 rounded-lg border p-1.5"
      >
        {destinations.map((item) => (
          <IconButton key={item.label} {...item} compact />
        ))}
      </nav>
      <nav
        aria-label="Pestañas superiores"
        className="flex max-w-xl flex-wrap gap-1 rounded-lg border p-1.5"
      >
        {destinations.map((item) => (
          <IconButton key={item.label} {...item} />
        ))}
      </nav>
    </div>
  ),
};

export const IconoPersonalizado: Story = {
  render: () => (
    <icons.AnimatedIcon role="img" aria-label="Ubicación">
      <MapPin />
    </icons.AnimatedIcon>
  ),
};
