"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Re-renders the current page on the server (keeping scroll and client state), which draws a new
 * random pick for the home "discover" row.
 */
export function ReshuffleButton({ label }: { label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => startTransition(() => router.refresh())}
      disabled={pending}
      aria-busy={pending}
      className="shrink-0 rounded-full text-brand-strong hover:text-brand-strong"
    >
      <Shuffle aria-hidden className={cn("size-4 transition-transform", pending && "animate-spin motion-reduce:animate-none")} />
      {label}
    </Button>
  );
}
