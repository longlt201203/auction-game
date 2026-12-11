"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BoxIcon, CoinsIcon, Grid3x3Icon, LibraryIcon, PackageIcon, PercentIcon, TagsIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin/categories", label: "Categories", icon: TagsIcon },
  { href: "/admin/items", label: "Items", icon: PackageIcon },
  { href: "/admin/collections", label: "Collections", icon: LibraryIcon },
  { href: "/admin/rarity-rates", label: "Rarity rates", icon: PercentIcon },
  { href: "/admin/rarity-values", label: "Rarity values", icon: CoinsIcon },
  { href: "/admin/box-size", label: "Box size", icon: Grid3x3Icon },
  { href: "/admin/boxes", label: "Box generator", icon: BoxIcon },
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="flex items-center gap-1 overflow-x-auto">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition-colors",
              active
                ? "bg-secondary font-medium text-secondary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
