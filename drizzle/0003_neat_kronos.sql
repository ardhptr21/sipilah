CREATE TYPE "public"."delivery_status" AS ENUM('menunggu_konfirmasi', 'diterima', 'ditolak_penerima');--> statement-breakpoint
CREATE TYPE "public"."partner_type" AS ENUM('pengepul', 'bank_sampah', 'pengangkut', 'tpa');--> statement-breakpoint
CREATE TYPE "public"."proof_status" AS ENUM('belum_lengkap', 'lengkap');--> statement-breakpoint
CREATE TABLE "partner" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"facility_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "partner_type" NOT NULL,
	"contact" text,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "process_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "process_type_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "product_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_type_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "residue_shipment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"facility_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"weight_dag" integer NOT NULL,
	"method" "measure_method" NOT NULL,
	"partner_id" uuid NOT NULL,
	"staff_name" text NOT NULL,
	"vehicle" text,
	"note" text,
	"delivery_status" "delivery_status" DEFAULT 'menunggu_konfirmasi' NOT NULL,
	"received_weight_dag" integer,
	"confirmed_at" timestamp with time zone,
	"proof_status" "proof_status" DEFAULT 'belum_lengkap' NOT NULL,
	"dup_flag" boolean DEFAULT false NOT NULL,
	"recorded_by" text NOT NULL,
	"device_id" uuid,
	"validation_status" "validation_status" DEFAULT 'menunggu_validasi' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"source_op_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "residue_shipment_weight_ck" CHECK ("residue_shipment"."weight_dag" > 0)
);
--> statement-breakpoint
ALTER TABLE "partner" ADD CONSTRAINT "partner_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD CONSTRAINT "residue_shipment_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD CONSTRAINT "residue_shipment_partner_id_partner_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partner"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD CONSTRAINT "residue_shipment_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "partner_facility_name_uq" ON "partner" USING btree ("facility_id","name");--> statement-breakpoint
CREATE INDEX "residue_facility_occurred_idx" ON "residue_shipment" USING btree ("facility_id","occurred_at");--> statement-breakpoint
CREATE INDEX "residue_facility_status_idx" ON "residue_shipment" USING btree ("facility_id","validation_status");--> statement-breakpoint
CREATE INDEX "residue_recorded_by_idx" ON "residue_shipment" USING btree ("recorded_by","occurred_at");