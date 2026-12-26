import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

import { OverlayContainerContext } from "../../../overlay_container/context";

const Dialog = ({
  modal,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) => {
  const container = React.useContext(OverlayContainerContext);

  return (
    <DialogPrimitive.Root
      data-slot="dialog"
      modal={container ? false : modal}
      {...props}
    />
  );
};

export { Dialog };
