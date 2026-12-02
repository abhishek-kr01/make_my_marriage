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
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b pb-3 sm:pb-4">
      <div className="min-w-0 space-y-1">
        <h1 className="page-title workspace-title">{title}</h1>
        <p className="reading-measure text-sm/6 text-muted-foreground wrap-anywhere sm:text-base/6">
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
