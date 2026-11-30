CREATE TYPE "public"."measure_method" AS ENUM('ditimbang', 'perkiraan');--> statement-breakpoint
CREATE TYPE "public"."validation_status" AS ENUM('menunggu_validasi', 'tervalidasi', 'ditolak', 'dibatalkan');--> statement-breakpoint
CREATE TABLE "device" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"user_agent" text,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_sync_at" timestamp with time zone,
	"reported_pending" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "intake" (
	"id" uuid PRIMARY KEY NOT NULL,
	"facility_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"service_area_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"container_id" uuid,
	"gross_dag" integer NOT NULL,
	"tare_dag" integer NOT NULL,
	"net_dag" integer GENERATED ALWAYS AS (gross_dag - tare_dag) STORED NOT NULL,
	"method" "measure_method" NOT NULL,
	"note" text,
	"dup_flag" boolean DEFAULT false NOT NULL,
	"recorded_by" text NOT NULL,
	"device_id" uuid,
	"validation_status" "validation_status" DEFAULT 'menunggu_validasi' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"source_op_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "intake_weights_ck" CHECK ("intake"."tare_dag" >= 0 AND "intake"."tare_dag" <= "intake"."gross_dag")
);
--> statement-breakpoint
CREATE TABLE "service_area" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"facility_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_op" (
	"op_id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"device_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"payload_hash" text NOT NULL,
	"result" jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "device" ADD CONSTRAINT "device_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake" ADD CONSTRAINT "intake_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake" ADD CONSTRAINT "intake_service_area_id_service_area_id_fk" FOREIGN KEY ("service_area_id") REFERENCES "public"."service_area"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake" ADD CONSTRAINT "intake_category_id_waste_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."waste_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake" ADD CONSTRAINT "intake_container_id_container_id_fk" FOREIGN KEY ("container_id") REFERENCES "public"."container"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake" ADD CONSTRAINT "intake_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_area" ADD CONSTRAINT "service_area_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_op" ADD CONSTRAINT "sync_op_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "intake_facility_occurred_idx" ON "intake" USING btree ("facility_id","occurred_at");--> statement-breakpoint
CREATE INDEX "intake_facility_status_idx" ON "intake" USING btree ("facility_id","validation_status");--> statement-breakpoint
CREATE INDEX "intake_recorded_by_idx" ON "intake" USING btree ("recorded_by","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "service_area_facility_name_uq" ON "service_area" USING btree ("facility_id","name");