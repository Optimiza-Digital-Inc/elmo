ALTER TABLE "run_extractions" ADD COLUMN "follow_up_excerpt" text;--> statement-breakpoint
ALTER TABLE "run_extractions" ADD COLUMN "follow_up_key" text;--> statement-breakpoint
CREATE INDEX "run_extractions_follow_up_idx" ON "run_extractions" USING btree ("run_id") WHERE "run_extractions"."follow_up_key" IS NOT NULL;