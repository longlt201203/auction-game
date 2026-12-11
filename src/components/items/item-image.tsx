"use client";

import { useState } from "react";
import { ImageIcon, LibraryIcon, TagIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CategorySummary } from "@/shared/categories";

type CategoryLike = Pick<CategorySummary, "name" | "iconUrl">;

/**
 * Shows the first URL in `sources` that loads, or `FallbackIcon` when none is set or all fail.
 * Uses a plain <img>: linked images can come from any host, which next/image would need allowlisted.
 */
function ImageWithFallback({
  sources,
  alt,
  fallbackIcon: FallbackIcon,
  className,
  iconClassName,
}: {
  sources: (string | null | undefined)[];
  alt: string;
  fallbackIcon: LucideIcon;
  className?: string;
  iconClassName?: string;
}) {
  // Remember which URLs failed so a new URL is tried again without needing an effect to reset state.
  const [failed, setFailed] = useState<string[]>([]);
  const src = sources.find((s): s is string => !!s && !failed.includes(s));

  if (!src) return <FallbackIcon className={cn("shrink-0", className, iconClassName)} aria-hidden />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed((f) => [...f, src])}
      className={cn("shrink-0 object-contain", className)}
    />
  );
}

/**
 * An item's picture. Falls back to its category's icon, then to a generic image icon, when a picture is
 * missing or fails to load. Always render item pictures with this component.
 */
export function ItemImage({
  imageUrl,
  category,
  name,
  className,
  iconClassName,
}: {
  imageUrl: string | null;
  /** Gives the fallback icon; null (e.g. a form with no category picked yet) skips it. */
  category: CategoryLike | null;
  name: string;
  /** Applied to the <img> or the fallback icon. Size the image here (e.g. "size-8"). */
  className?: string;
  /** Extra classes for the generic fallback icon only. */
  iconClassName?: string;
}) {
  return (
    <ImageWithFallback
      sources={[imageUrl, category?.iconUrl]}
      alt={name}
      fallbackIcon={ImageIcon}
      className={className}
      iconClassName={iconClassName}
    />
  );
}

/** A category's icon, or a generic tag icon when it has none or it fails to load. */
export function CategoryIcon({
  category,
  className,
  iconClassName,
}: {
  category: CategoryLike;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <ImageWithFallback
      sources={[category.iconUrl]}
      alt={category.name}
      fallbackIcon={TagIcon}
      className={cn("size-4", className)}
      iconClassName={iconClassName}
    />
  );
}

/** A collection's cover picture, or a generic library icon when it has none or it fails to load. */
export function CollectionCover({
  collection,
  className,
  iconClassName,
}: {
  collection: { name: string; imageUrl: string | null };
  className?: string;
  iconClassName?: string;
}) {
  return (
    <ImageWithFallback
      sources={[collection.imageUrl]}
      alt={collection.name}
      fallbackIcon={LibraryIcon}
      className={cn("size-4", className)}
      iconClassName={iconClassName}
    />
  );
}
