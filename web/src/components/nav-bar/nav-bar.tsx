"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ImageBatch } from "@/components/image-batch/image-batch";

import type { FC } from "react";

const LINKS: ReadonlyArray<[string, string]> = [
  ["/", "задачи"],
  ["/board", "борда"],
  ["/access", "доступы"],
  ["/settings", "настройки"],
];

export const NavBar: FC = () => {
  const pathname = usePathname();

  return (
    <nav className="app-nav">
      <Link className="app-brand" href="/">
        flow
      </Link>
      {LINKS.map(([href, title]) => (
        <Link key={href} className={`nav-link${pathname === href ? " active" : ""}`} href={href}>
          {title}
        </Link>
      ))}
      <ImageBatch />
    </nav>
  );
};
