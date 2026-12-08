-- Giveaway winners are emailed when drawn, and the admin can send reminders. Additive only:
-- existing winners start at 0 sends and no send time.
ALTER TABLE "giveaway_winners" ADD COLUMN "email_sent_at" TIMESTAMPTZ(6);
ALTER TABLE "giveaway_winners" ADD COLUMN "email_send_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "giveaway_winners" ADD CONSTRAINT "giveaway_winners_email_send_count" CHECK ("email_send_count" >= 0);
