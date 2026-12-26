import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "../button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../sheet";
import { OverlayContainerContext } from "./index";

interface PaneProps {
  name: string;
  focused: boolean;
  onFocus: () => void;
}

const Pane = ({ name, focused, onFocus }: PaneProps) => {
  const [container, setContainer] = useState<HTMLElement | null>(null);

  return (
    <section
      aria-label={name}
      className="relative h-full min-w-0 flex-1 rounded-lg border"
      onPointerDownCapture={onFocus}
      onFocusCapture={onFocus}
    >
      {container && (
        <OverlayContainerContext.Provider value={container}>
          <div className="flex flex-col items-start gap-3 p-4 text-sm">
            <p>
              {name}
              {focused && (
                <span className="text-muted-foreground"> · En uso</span>
              )}
            </p>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">Abrir diálogo</Button>
              </DialogTrigger>
              <DialogContent className="max-w-[calc(100%-2rem)]">
                <DialogHeader>
                  <DialogTitle>Diálogo de {name}</DialogTitle>
                  <DialogDescription>
                    El otro panel se puede seguir usando.
                  </DialogDescription>
                </DialogHeader>
              </DialogContent>
            </Dialog>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline">Abrir hoja</Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Hoja de {name}</SheetTitle>
                  <SheetDescription>
                    Se queda dentro de su panel.
                  </SheetDescription>
                </SheetHeader>
              </SheetContent>
            </Sheet>
          </div>
        </OverlayContainerContext.Provider>
      )}
      <div
        ref={setContainer}
        data-overlay-focus={focused}
        className="pointer-events-none absolute inset-0 overflow-clip rounded-lg [contain:layout_paint] *:pointer-events-auto"
      />
    </section>
  );
};

const Panes = () => {
  const [focused, setFocused] = useState("Expediente");

  return (
    <div className="flex h-96 gap-2 p-4">
      {["Expediente", "Tareas"].map((name) => (
        <Pane
          key={name}
          name={name}
          focused={focused === name}
          onFocus={() => setFocused(name)}
        />
      ))}
    </div>
  );
};

const meta = {
  title: "Components/OverlayContainer",
  component: Panes,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Panes>;

export default meta;

type Story = StoryObj<typeof meta>;

export const DosPaneles: Story = {};
