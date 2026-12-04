"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DataNote } from "./ui";

const LINKS = [
  ["/", "Home"],
  ["/draft", "Draft"],
  ["/assets", "Assets"],
  ["/shootout", "Shootout"],
  ["/squad", "My Squad"],
  ["/leaderboard", "Leaderboard"],
  ["/leagues", "Leagues"],
];

export function Header() {
  const path = usePathname();
  return (
    <header className="top">
      <Link href="/" className="logo" aria-label="SolGecko Draft home">
        <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
          <circle cx="16" cy="16" r="16" fill="var(--plum)" />
          <path d="M16 5c4 0 6 3 5 6l5-2-3 5 4 2-6 1c0 4-1 8-5 11-1-3 1-4 2-5-4 0-6-2-7-6l-5-1 4-2-3-5 5 2c-1-3 0-6 4-6Z" fill="var(--ivory)" />
        </svg>
        <span>SolGecko Draft</span>
      </Link>
      <nav aria-label="Main">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} aria-current={path === href || (href !== "/" && path.startsWith(`${href}/`)) ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <Link href="/squad" className="top-cta">My team ↗</Link>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <p>Free to play. Fantasy credits have no cash value. Nothing here is investment advice.</p>
      <DataNote />
    </footer>
  );
}
