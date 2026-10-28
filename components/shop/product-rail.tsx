"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * One row of product cards that scrolls sideways a page at a time (4 / 3 / 2 cards by width).
 * Swipe works natively; arrows on the row edges show only when there is more in that direction.
 * Cards are rendered by the server and passed in as `<li>` children; `heading` and `actions`
 * fill the row above.
 */
export function ProductRail({
  label,
  heading,
  actions,
  children,
}: {
  label: string;
  heading: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("home.rail");
  const listRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: true });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const update = () => {
      // 1px slack for sub-pixel scroll positions.
      setEdges({
        atStart: list.scrollLeft <= 1,
        atEnd: list.scrollLeft + list.clientWidth >= list.scrollWidth - 1,
      });
    };
    update();
    list.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => {
      list.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);

  function page(direction: 1 | -1) {
    const list = listRef.current;
    if (!list) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ left: direction * list.clientWidth, behavior: reduceMotion ? "auto" : "smooth" });
  }

  const scrollable = !(edges.atStart && edges.atEnd);

  return (
    <div role="group" aria-roledescription="carousel" aria-label={label} className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        {heading}
        {actions}
      </div>
      <div className="relative">
        <ul
          ref={listRef}
          className="-my-3 flex snap-x snap-mandatory gap-3 overflow-x-auto py-3 [scrollbar-width:none] sm:gap-4 [&::-webkit-scrollbar]:hidden [&>li]:flex [&>li]:shrink-0 [&>li]:snap-start [&>li]:basis-[calc((100%-0.75rem)/2)] sm:[&>li]:basis-[calc((100%-1rem)/2)] md:[&>li]:basis-[calc((100%-2rem)/3)] lg:[&>li]:basis-[calc((100%-3rem)/4)]"
        >
          {children}
        </ul>
        {scrollable && (
          <>
            <RailArrow side="left" label={t("previous")} hidden={edges.atStart} onClick={() => page(-1)} />
            <RailArrow side="right" label={t("next")} hidden={edges.atEnd} onClick={() => page(1)} />
          </>
        )}
      </div>
    </div>
  );
}

/** Sits on the row's edge, level with the card pictures. Touch screens swipe instead. */
function RailArrow({
  side,
  label,
  hidden,
  onClick,
}: {
  side: "left" | "right";
  label: string;
  hidden: boolean;
  onClick: () => void;
}) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={label}
      disabled={hidden}
      onClick={onClick}
      className={cn(
        "absolute top-[40%] z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full border bg-card/90 text-foreground shadow-md backdrop-blur-md transition-opacity sm:grid",
        "hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        "disabled:pointer-events-none disabled:opacity-0",
        side === "left" ? "-left-4" : "-right-4",
      )}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
