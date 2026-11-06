-- Gifts: a customer buys a product for someone else. Additive only.

-- AlterEnum
ALTER TYPE "OrderKind" ADD VALUE 'GIFT';
ALTER TYPE "NotificationType" ADD VALUE 'GIFT_CLAIMED';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "is_gift_delivery" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "gifts" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "sender_name" TEXT NOT NULL,
    "message" TEXT,
    "recipient_email" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'th',
    "token_version" INTEGER NOT NULL DEFAULT 1,
    "email_sent_at" TIMESTAMPTZ(6),
    "email_attempt_at" TIMESTAMPTZ(6),
    "email_send_count" INTEGER NOT NULL DEFAULT 0,
    "claimed_by" UUID,
    "claimed_at" TIMESTAMPTZ(6),
    "delivery_order_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gifts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "gifts_order_id_key" ON "gifts"("order_id");
CREATE UNIQUE INDEX "gifts_delivery_order_id_key" ON "gifts"("delivery_order_id");
CREATE INDEX "gifts_claimed_by_idx" ON "gifts"("claimed_by");

-- AddForeignKey
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_claimed_by_fkey" FOREIGN KEY ("claimed_by") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_delivery_order_id_fkey" FOREIGN KEY ("delivery_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Server-only table (Prisma via the service connection); no client policies.
ALTER TABLE "gifts" ENABLE ROW LEVEL SECURITY;
