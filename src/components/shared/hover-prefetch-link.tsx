"use client";

import { useState, type ComponentProps } from "react";
import NextLink from "next/link";

/**
 * next/link that prefetches only once someone points at it, or reaches it by
 * keyboard. The default prefetches every link on screen, and here each of those
 * is a proxy run and a server render, so a sidebar beside a ticket list cost
 * dozens per visit. Use it wherever many links show at once.
 */
export default function HoverPrefetchLink({
  onPointerEnter,
  onFocus,
  ...props
}: Omit<ComponentProps<typeof NextLink>, "prefetch">) {
  const [intent, setIntent] = useState(false);

  return (
    <NextLink
      {...props}
      prefetch={intent ? null : false}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        // A touch is already the tap: the navigation itself follows.
        if (event.pointerType === "mouse") setIntent(true);
      }}
      onFocus={(event) => {
        onFocus?.(event);
        if (event.currentTarget.matches(":focus-visible")) setIntent(true);
      }}
    />
  );
}
