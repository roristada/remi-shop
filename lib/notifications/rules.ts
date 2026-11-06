import type { NotificationType } from "@/lib/generated/prisma/enums";

// Pure notification rules (no DB): what a row's params may hold and where it links.

/** Snapshot values a message may use. Every field is plain text, never rendered as HTML. */
export type NotificationParams = {
  productNameTH?: string;
  productNameEN?: string;
  versionNumber?: string;
  orderNumber?: string;
  reason?: string;
  /** REVIEW_REMINDER: which purchase and which reminder (days after approval), for de-duplication. */
  productId?: string;
  stage?: string;
  /** PRODUCT_AVAILABLE: where the notification leads. */
  productSlug?: string;
  /** PRODUCT_UPDATED: "files" when files of an existing version changed rather than a new version. */
  update?: string;
  /** License notifications: which request the link opens. */
  requestId?: string;
  /** GIVEAWAY_WON: the giveaway page the winner claims on. */
  giveawaySlug?: string;
};

const PARAM_KEYS = [
  "productNameTH",
  "productNameEN",
  "versionNumber",
  "orderNumber",
  "reason",
  "productId",
  "stage",
  "productSlug",
  "update",
  "requestId",
  "giveawaySlug",
] as const;

/** Reads a stored params value defensively: unknown keys and non-strings are dropped. */
export function parseNotificationParams(value: unknown): NotificationParams {
  const out: NotificationParams = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  const record = value as Record<string, unknown>;
  for (const key of PARAM_KEYS) {
    const v = record[key];
    if (typeof v === "string") out[key] = v;
  }
  return out;
}

export const ADMIN_NOTIFICATION_TYPES = [
  "ADMIN_SLIP_SUBMITTED",
  "ADMIN_LICENSE_REQUESTED",
  "ADMIN_LICENSE_RESPONDED",
] as const satisfies NotificationType[];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where a notification leads. `localized` paths get the viewer's locale prefix; admin paths do
 * not. Derived here rather than stored, so a row can never carry an arbitrary URL.
 */
export function notificationTarget(
  type: NotificationType,
  params: NotificationParams,
): { path: string; localized: boolean } {
  switch (type) {
    case "PRODUCT_UPDATED":
      return { path: "/downloads", localized: true };
    case "PAYMENT_APPROVED":
    case "PAYMENT_REJECTED":
    case "REVIEW_REMINDER":
      return params.orderNumber
        ? { path: `/orders/${encodeURIComponent(params.orderNumber)}`, localized: true }
        : { path: "/orders", localized: true };
    case "GIFT_CLAIMED":
      return { path: "/account/gifts", localized: true };
    case "PRODUCT_AVAILABLE":
      return params.productSlug
        ? { path: `/product/${encodeURIComponent(params.productSlug)}`, localized: true }
        : { path: "/shop", localized: true };
    case "GIVEAWAY_WON":
      return params.giveawaySlug
        ? { path: `/giveaways/${encodeURIComponent(params.giveawaySlug)}`, localized: true }
        : { path: "/giveaways", localized: true };
    case "LICENSE_APPROVED":
    case "LICENSE_REJECTED":
    case "LICENSE_CHANGES_REQUESTED":
      return params.requestId && UUID.test(params.requestId)
        ? { path: `/account/licenses/${params.requestId}`, localized: true }
        : { path: "/account/licenses", localized: true };
    case "ADMIN_SLIP_SUBMITTED":
      return { path: "/admin/payments", localized: false };
    case "ADMIN_LICENSE_REQUESTED":
    case "ADMIN_LICENSE_RESPONDED":
      return params.requestId && UUID.test(params.requestId)
        ? { path: `/admin/licenses/${params.requestId}`, localized: false }
        : { path: "/admin/licenses", localized: false };
  }
}

export const NOTIFICATION_PAGE_SIZE = 10;
/** Badge shows "9+" above this. */
export const UNREAD_BADGE_MAX = 9;
