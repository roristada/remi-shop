import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/lib/generated/prisma/enums";
import type { OrderDisplayStatus } from "@/lib/orders/export";
import { cn } from "@/lib/utils";

// The label is always shown, so status is never conveyed by color alone.
export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "bg-primary/60 text-foreground",
  WAITING_REVIEW: "bg-secondary text-secondary-foreground",
  PAYMENT_REJECTED: "bg-destructive/10 text-destructive",
  COMPLETED: "bg-success/10 text-success",
  CANCELLED: "bg-muted text-muted-foreground",
};

/** Admin lists: the stored statuses plus "paid gift nobody has claimed yet" (see orderDisplayStatus). */
export const ORDER_DISPLAY_STATUS_STYLES: Record<OrderDisplayStatus, string> = {
  ...ORDER_STATUS_STYLES,
  GIFT_UNCLAIMED: "bg-warning/15 text-warning",
};

export function OrderStatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const t = useTranslations("cart.status");
  return <Badge className={cn(ORDER_STATUS_STYLES[status], className)}>{t(status)}</Badge>;
}
