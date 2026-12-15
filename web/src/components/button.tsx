import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "default" | "primary" | "ghost";

function classes(variant: Variant = "default") {
  if (variant === "primary") return "btn btn--primary";
  if (variant === "ghost") return "btn btn--ghost";
  return "btn";
}

export function Button({
  variant = "default",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; children: ReactNode }) {
  return (
    <button className={classes(variant)} {...rest}>
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  variant = "default",
  children,
  external,
}: {
  href: string;
  variant?: Variant;
  children: ReactNode;
  external?: boolean;
}) {
  if (external) {
    return (
      <a className={classes(variant)} href={href} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    );
  }
  return (
    <Link className={classes(variant)} href={href}>
      {children}
    </Link>
  );
}
