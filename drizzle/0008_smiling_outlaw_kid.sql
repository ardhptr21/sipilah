CREATE TYPE "public"."issue_severity" AS ENUM('rendah', 'sedang', 'tinggi');--> statement-breakpoint
CREATE TYPE "public"."issue_status" AS ENUM('dilaporkan', 'diverifikasi', 'ditangani', 'selesai');--> statement-breakpoint
CREATE TYPE "public"."issue_type" AS ENUM('mesin_rusak', 'timbangan_bermasalah', 'petugas_kurang', 'sampah_tidak_terpilah', 'listrik_padam', 'armada_terlambat', 'lainnya');--> statement-breakpoint
CREATE TABLE "issue" (
	"id" uuid PRIMARY KEY NOT NULL,
	"facility_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dup_flag" boolean DEFAULT false NOT NULL,
	"recorded_by" text NOT NULL,
	"device_id" uuid,
	"validation_status" "validation_status" DEFAULT 'menunggu_validasi' NOT NULL,
	"validated_by" text,
	"validated_at" timestamp with time zone,
	"status_reason" text,
	"version" integer DEFAULT 1 NOT NULL,
	"source_op_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"type" "issue_type" NOT NULL,
	"severity" "issue_severity" NOT NULL,
	"impact" text NOT NULL,
	"status" "issue_status" DEFAULT 'dilaporkan' NOT NULL,
	"pic_user_id" text,
	"resolution_action" text,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "issue_resolved_ck" CHECK ("issue"."status" <> 'selesai' OR ("issue"."resolution_action" IS NOT NULL AND length(trim("issue"."resolution_action")) > 0 AND "issue"."resolved_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "issue_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"from_status" "issue_status",
	"to_status" "issue_status" NOT NULL,
	"note" text,
	"actor_user_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "service_schedule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"facility_id" uuid NOT NULL,
	"service_area_id" uuid NOT NULL,
	"weekday" integer NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"note" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_weekday_ck" CHECK ("service_schedule"."weekday" BETWEEN 1 AND 7),
	CONSTRAINT "schedule_time_ck" CHECK ("service_schedule"."start_time" < "service_schedule"."end_time")
);
--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_validated_by_user_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue" ADD CONSTRAINT "issue_pic_user_id_user_id_fk" FOREIGN KEY ("pic_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_event" ADD CONSTRAINT "issue_event_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issue"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_event" ADD CONSTRAINT "issue_event_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_schedule" ADD CONSTRAINT "service_schedule_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_schedule" ADD CONSTRAINT "service_schedule_service_area_id_service_area_id_fk" FOREIGN KEY ("service_area_id") REFERENCES "public"."service_area"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "issue_facility_status_idx" ON "issue" USING btree ("facility_id","status");--> statement-breakpoint
CREATE INDEX "issue_facility_occurred_idx" ON "issue" USING btree ("facility_id","occurred_at");--> statement-breakpoint
CREATE INDEX "issue_event_issue_idx" ON "issue_event" USING btree ("issue_id","at");--> statement-breakpoint
CREATE INDEX "schedule_facility_idx" ON "service_schedule" USING btree ("facility_id","weekday");