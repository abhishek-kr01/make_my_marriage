import type { ReactNode } from "react";

export function WorkspacePageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <h1 className="page-title workspace-title">{title}</h1>
        <p className="reading-measure wrap-anywhere text-muted-foreground">
          {description}
        </p>
      </div>
      {actions && (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 [&>*]:min-w-0 [&>*]:max-w-full [&>*]:wrap-anywhere">
          {actions}
        </div>
      )}
    </header>
  );
}
