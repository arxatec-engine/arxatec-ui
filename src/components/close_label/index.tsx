import type { ReactNode } from "react";
import { CloseLabelContext } from "./context";

export interface CloseLabelProviderProps {
  label: string;
  children: ReactNode;
}

export const CloseLabelProvider = ({
  label,
  children,
}: CloseLabelProviderProps) => (
  <CloseLabelContext.Provider value={label}>
    {children}
  </CloseLabelContext.Provider>
);
