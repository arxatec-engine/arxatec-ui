import { FileX2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface PageErrorStateProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  code?: string;
  action?: ReactNode;
}

export const PageErrorState = ({
  title,
  description,
  icon: Icon = FileX2,
  code,
  action,
}: PageErrorStateProps) => (
  <div
    data-slot="page-error-state"
    className="grid min-h-0 flex-1 grid-rows-[1fr_auto_2fr] overflow-y-auto bg-background px-6 py-8 text-foreground"
  >
    <div className="row-start-2 mx-auto w-full max-w-md">
      <div role="alert" className="[overflow-wrap:anywhere]">
        <Icon aria-hidden="true" className="mb-5 size-9 text-muted-foreground" strokeWidth={1.5} />
        <h2 className="text-xl font-medium tracking-tight">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
        {code && <p className="mt-3 text-xs tracking-wide text-muted-foreground">{code}</p>}
      </div>
      {action && <div className="mt-6 flex justify-end">{action}</div>}
    </div>
  </div>
);
