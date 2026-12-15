import type { ReactNode } from "react";

export function Sheet({
  children,
  flat = false,
  className = "",
}: {
  children: ReactNode;
  flat?: boolean;
  className?: string;
}) {
  return <div className={`sheet ${flat ? "sheet--flat" : ""} ${className}`.trim()}>{children}</div>;
}
