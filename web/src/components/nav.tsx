"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Assets" },
  { href: "/underwrite", label: "Underwrite" },
  { href: "/borrow", label: "Borrow" },
  { href: "/registry", label: "Registry" },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav className="nav" aria-label="Primary">
      <Link href="/" className="wordmark">
        Haircut
      </Link>
      <div className="nav-links">
        {links.map((l) => {
          const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
          return (
            <Link key={l.href} href={l.href} className="nav-link" data-active={active}>
              {l.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
