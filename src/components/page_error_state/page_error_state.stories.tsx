import type { Meta, StoryObj } from "@storybook/react-vite";
import { WifiOff } from "lucide-react";
import { Button } from "../button";
import { PageErrorState } from "./index";

const meta = {
  title: "Components/PageErrorState",
  component: PageErrorState,
  parameters: { layout: "fullscreen" },
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div className="flex h-screen flex-col">
        <Story />
      </div>
    ),
  ],
  argTypes: { action: { control: false }, icon: { control: false } },
  args: {
    action: (
      <Button type="button" size="sm" className="rounded-lg">
        Recargar
      </Button>
    ),
  },
} satisfies Meta<typeof PageErrorState>;

export default meta;

export const NavigationError: StoryObj<typeof meta> = {
  args: {
    title: "No se encontró el sitio",
    description: "No se pudo encontrar ejemplo.invalid. Revisa la dirección.",
    code: "ERR_NAME_NOT_RESOLVED",
  },
};

export const Offline: StoryObj<typeof meta> = {
  args: {
    title: "Sin conexión a internet",
    description: "Comprueba tu conexión de red y vuelve a intentarlo.",
    icon: WifiOff,
    code: "ERR_INTERNET_DISCONNECTED",
  },
};
