CREATE TYPE "public"."correction_status" AS ENUM('menunggu', 'disetujui', 'ditolak', 'konflik');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"facility_id" uuid,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"action" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"reason" text,
	"actor_user_id" text NOT NULL,
	"op_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "correction_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"facility_id" uuid NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"base_version" integer NOT NULL,
	"proposed" jsonb NOT NULL,
	"reason" text NOT NULL,
	"requested_by" text NOT NULL,
	"status" "correction_status" DEFAULT 'menunggu' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "batch" ADD COLUMN "validated_by" text;--> statement-breakpoint
ALTER TABLE "batch" ADD COLUMN "validated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "batch" ADD COLUMN "status_reason" text;--> statement-breakpoint
ALTER TABLE "distribution" ADD COLUMN "validated_by" text;--> statement-breakpoint
ALTER TABLE "distribution" ADD COLUMN "validated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "distribution" ADD COLUMN "status_reason" text;--> statement-breakpoint
ALTER TABLE "intake" ADD COLUMN "validated_by" text;--> statement-breakpoint
ALTER TABLE "intake" ADD COLUMN "validated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "intake" ADD COLUMN "status_reason" text;--> statement-breakpoint
ALTER TABLE "loss_record" ADD COLUMN "validated_by" text;--> statement-breakpoint
ALTER TABLE "loss_record" ADD COLUMN "validated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "loss_record" ADD COLUMN "status_reason" text;--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD COLUMN "validated_by" text;--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD COLUMN "validated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD COLUMN "status_reason" text;--> statement-breakpoint
ALTER TABLE "stock_count" ADD COLUMN "validated_by" text;--> statement-breakpoint
ALTER TABLE "stock_count" ADD COLUMN "validated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "stock_count" ADD COLUMN "status_reason" text;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction_request" ADD CONSTRAINT "correction_request_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction_request" ADD CONSTRAINT "correction_request_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction_request" ADD CONSTRAINT "correction_request_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_entity_idx" ON "audit_log" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_facility_at_idx" ON "audit_log" USING btree ("facility_id","at");--> statement-breakpoint
CREATE INDEX "correction_facility_status_idx" ON "correction_request" USING btree ("facility_id","status");--> statement-breakpoint
CREATE INDEX "correction_entity_idx" ON "correction_request" USING btree ("entity_type","entity_id");--> statement-breakpoint
ALTER TABLE "batch" ADD CONSTRAINT "batch_validated_by_user_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution" ADD CONSTRAINT "distribution_validated_by_user_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake" ADD CONSTRAINT "intake_validated_by_user_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loss_record" ADD CONSTRAINT "loss_record_validated_by_user_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD CONSTRAINT "residue_shipment_validated_by_user_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_count" ADD CONSTRAINT "stock_count_validated_by_user_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;