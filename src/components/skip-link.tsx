import type { MouseEventHandler } from "react";

export function SkipLink({
  target = "main-content",
  onClick,
}: {
  target?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}) {
  return (
    <a href={`#${target}`} className="skip-link" onClick={onClick}>
      Skip to main content
    </a>
  );
}
