"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Windows 11 風の線画アイコン（20px） */
const ICONS: Record<string, React.ReactNode> = {
  calendar: (
    <>
      <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
      <path d="M3 8.5h14M7 2.5v4M13 2.5v4" />
    </>
  ),
  todo: (
    <>
      <path d="M3.5 5.5l1.5 1.5 2.5-3M3.5 12.5l1.5 1.5 2.5-3" />
      <path d="M10 6h7M10 13h7" />
    </>
  ),
  sites: (
    <>
      <path d="M3 17V7.5l5-3 5 3V17" />
      <path d="M13 10h4v7M1.5 17h17M6.5 10h3M6.5 13h3" />
    </>
  ),
  arrangements: (
    <>
      <rect x="4" y="3" width="12" height="15" rx="2" />
      <path d="M7.5 3V2h5v1M7 8h6M7 11h6M7 14h4" />
    </>
  ),
  admin: (
    <>
      <circle cx="10" cy="10" r="2.5" />
      <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" />
    </>
  ),
};

export function NavIcon({ name }: { name: string }) {
  return (
    <svg className="nav-icon" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor"
      strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

export function NavLinks({ links }: { links: { href: string; label: string; icon: string }[] }) {
  const path = usePathname();
  return (
    <nav className="nav">
      {links.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
            <NavIcon name={l.icon} />
            <span>{l.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
