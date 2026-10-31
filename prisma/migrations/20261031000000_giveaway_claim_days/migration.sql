-- Per-giveaway claim window (was a fixed 7 days). Additive; existing giveaways keep 7.
ALTER TABLE "giveaways" ADD COLUMN "claim_days" INTEGER NOT NULL DEFAULT 7;
ALTER TABLE "giveaways" ADD CONSTRAINT "giveaways_claim_days_check" CHECK ("claim_days" BETWEEN 1 AND 60);
