import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";

import { classNameControl } from "@/utilities/storybook";
import { ScrollArea } from "./index";

type ScrollAreaStoryArgs = ComponentProps<typeof ScrollArea> & {
  itemCount?: number;
};

const meta = {
  title: "Components/ScrollArea",
  component: ScrollArea,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
  argTypes: {
    ...classNameControl,
    itemCount: {
      control: "number",
      description: "Número de filas de ejemplo",
      name: "Elementos",
    },
  },
  decorators: [
    (Story) => (
      <div className="h-48 w-64 rounded-md border">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<ScrollAreaStoryArgs>;

export default meta;

type Story = StoryObj<ScrollAreaStoryArgs>;

export const Default: Story = {
  args: { itemCount: 24 },
  render: ({ itemCount = 24, ...args }) => (
    <ScrollArea className="h-full" {...args}>
      <div className="space-y-2 p-4">
        {Array.from({ length: itemCount }, (_, i) => (
          <p key={i} className="text-sm">
            Elemento de lista {i + 1}
          </p>
        ))}
      </div>
    </ScrollArea>
  ),
};

export const VisorPropio: Story = {
  args: { itemCount: 24, viewportAsChild: true },
  render: ({ itemCount = 24, ...args }) => (
    <ScrollArea className="h-full" {...args}>
      <ul className="bg-muted">
        {Array.from({ length: itemCount }, (_, i) => (
          <li key={i} className="px-4 py-1 text-sm">
            Elemento de lista {i + 1}
          </li>
        ))}
      </ul>
    </ScrollArea>
  ),
};
