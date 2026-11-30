CREATE TYPE "public"."batch_status" AS ENUM('berjalan', 'selesai', 'dibatalkan');--> statement-breakpoint
CREATE TYPE "public"."output_kind" AS ENUM('produk', 'residu');--> statement-breakpoint
CREATE TYPE "public"."stock_bucket" AS ENUM('bahan', 'proses', 'produk', 'residu');--> statement-breakpoint
CREATE TABLE "batch" (
	"id" uuid PRIMARY KEY NOT NULL,
	"facility_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dup_flag" boolean DEFAULT false NOT NULL,
	"recorded_by" text NOT NULL,
	"device_id" uuid,
	"validation_status" "validation_status" DEFAULT 'menunggu_validasi' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"source_op_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"process_type_id" uuid NOT NULL,
	"status" "batch_status" DEFAULT 'berjalan' NOT NULL,
	"note" text,
	"ended_at" timestamp with time zone,
	"finished_by" text,
	"finish_note" text,
	"finish_op_id" uuid,
	CONSTRAINT "batch_ended_ck" CHECK ("batch"."ended_at" IS NULL OR "batch"."ended_at" >= "batch"."occurred_at")
);
--> statement-breakpoint
CREATE TABLE "batch_input" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"weight_dag" integer NOT NULL,
	"method" "measure_method" NOT NULL,
	CONSTRAINT "batch_input_weight_ck" CHECK ("batch_input"."weight_dag" > 0)
);
--> statement-breakpoint
CREATE TABLE "batch_output" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"kind" "output_kind" NOT NULL,
	"product_type_id" uuid,
	"weight_dag" integer NOT NULL,
	"method" "measure_method" NOT NULL,
	CONSTRAINT "batch_output_weight_ck" CHECK ("batch_output"."weight_dag" > 0),
	CONSTRAINT "batch_output_product_ck" CHECK (("batch_output"."kind" = 'produk') = ("batch_output"."product_type_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "distribution" (
	"id" uuid PRIMARY KEY NOT NULL,
	"facility_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dup_flag" boolean DEFAULT false NOT NULL,
	"recorded_by" text NOT NULL,
	"device_id" uuid,
	"validation_status" "validation_status" DEFAULT 'menunggu_validasi' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"source_op_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"product_type_id" uuid NOT NULL,
	"weight_dag" integer NOT NULL,
	"method" "measure_method" NOT NULL,
	"partner_id" uuid NOT NULL,
	"note" text,
	"delivery_status" "delivery_status" DEFAULT 'menunggu_konfirmasi' NOT NULL,
	"received_weight_dag" integer,
	"confirmed_at" timestamp with time zone,
	"confirmed_by" text,
	"delivery_note" text,
	"proof_status" "proof_status" DEFAULT 'belum_lengkap' NOT NULL,
	CONSTRAINT "distribution_weight_ck" CHECK ("distribution"."weight_dag" > 0),
	CONSTRAINT "distribution_received_ck" CHECK ("distribution"."received_weight_dag" IS NULL OR "distribution"."received_weight_dag" >= 0)
);
--> statement-breakpoint
CREATE TABLE "loss_record" (
	"id" uuid PRIMARY KEY NOT NULL,
	"facility_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dup_flag" boolean DEFAULT false NOT NULL,
	"recorded_by" text NOT NULL,
	"device_id" uuid,
	"validation_status" "validation_status" DEFAULT 'menunggu_validasi' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"source_op_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"weight_dag" integer NOT NULL,
	"method" "measure_method" NOT NULL,
	"reason" text NOT NULL,
	"batch_id" uuid,
	CONSTRAINT "loss_weight_ck" CHECK ("loss_record"."weight_dag" > 0),
	CONSTRAINT "loss_reason_ck" CHECK (length(trim("loss_record"."reason")) > 0)
);
--> statement-breakpoint
CREATE TABLE "stock_count" (
	"id" uuid PRIMARY KEY NOT NULL,
	"facility_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dup_flag" boolean DEFAULT false NOT NULL,
	"recorded_by" text NOT NULL,
	"device_id" uuid,
	"validation_status" "validation_status" DEFAULT 'menunggu_validasi' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"source_op_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "stock_count_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stock_count_id" uuid NOT NULL,
	"bucket" "stock_bucket" NOT NULL,
	"category_id" uuid,
	"product_type_id" uuid,
	"batch_id" uuid,
	"weight_dag" integer NOT NULL,
	"method" "measure_method" NOT NULL,
	CONSTRAINT "stock_count_line_weight_ck" CHECK ("stock_count_line"."weight_dag" >= 0)
);
--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD COLUMN "confirmed_by" text;--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD COLUMN "delivery_note" text;--> statement-breakpoint
ALTER TABLE "batch" ADD CONSTRAINT "batch_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch" ADD CONSTRAINT "batch_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch" ADD CONSTRAINT "batch_process_type_id_process_type_id_fk" FOREIGN KEY ("process_type_id") REFERENCES "public"."process_type"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch" ADD CONSTRAINT "batch_finished_by_user_id_fk" FOREIGN KEY ("finished_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_input" ADD CONSTRAINT "batch_input_batch_id_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_input" ADD CONSTRAINT "batch_input_category_id_waste_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."waste_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_output" ADD CONSTRAINT "batch_output_batch_id_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_output" ADD CONSTRAINT "batch_output_product_type_id_product_type_id_fk" FOREIGN KEY ("product_type_id") REFERENCES "public"."product_type"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution" ADD CONSTRAINT "distribution_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution" ADD CONSTRAINT "distribution_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution" ADD CONSTRAINT "distribution_product_type_id_product_type_id_fk" FOREIGN KEY ("product_type_id") REFERENCES "public"."product_type"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution" ADD CONSTRAINT "distribution_partner_id_partner_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partner"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution" ADD CONSTRAINT "distribution_confirmed_by_user_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loss_record" ADD CONSTRAINT "loss_record_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loss_record" ADD CONSTRAINT "loss_record_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loss_record" ADD CONSTRAINT "loss_record_batch_id_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_count" ADD CONSTRAINT "stock_count_facility_id_facility_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."facility"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_count" ADD CONSTRAINT "stock_count_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_count_line" ADD CONSTRAINT "stock_count_line_stock_count_id_stock_count_id_fk" FOREIGN KEY ("stock_count_id") REFERENCES "public"."stock_count"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_count_line" ADD CONSTRAINT "stock_count_line_category_id_waste_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."waste_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_count_line" ADD CONSTRAINT "stock_count_line_product_type_id_product_type_id_fk" FOREIGN KEY ("product_type_id") REFERENCES "public"."product_type"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_count_line" ADD CONSTRAINT "stock_count_line_batch_id_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "batch_facility_status_idx" ON "batch" USING btree ("facility_id","status");--> statement-breakpoint
CREATE INDEX "batch_facility_occurred_idx" ON "batch" USING btree ("facility_id","occurred_at");--> statement-breakpoint
CREATE INDEX "batch_recorded_by_idx" ON "batch" USING btree ("recorded_by","occurred_at");--> statement-breakpoint
CREATE INDEX "batch_input_batch_idx" ON "batch_input" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "batch_output_batch_idx" ON "batch_output" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "distribution_facility_occurred_idx" ON "distribution" USING btree ("facility_id","occurred_at");--> statement-breakpoint
CREATE INDEX "distribution_facility_status_idx" ON "distribution" USING btree ("facility_id","validation_status");--> statement-breakpoint
CREATE INDEX "distribution_recorded_by_idx" ON "distribution" USING btree ("recorded_by","occurred_at");--> statement-breakpoint
CREATE INDEX "loss_facility_occurred_idx" ON "loss_record" USING btree ("facility_id","occurred_at");--> statement-breakpoint
CREATE INDEX "loss_recorded_by_idx" ON "loss_record" USING btree ("recorded_by","occurred_at");--> statement-breakpoint
CREATE INDEX "stock_count_facility_occurred_idx" ON "stock_count" USING btree ("facility_id","occurred_at");--> statement-breakpoint
CREATE INDEX "stock_count_recorded_by_idx" ON "stock_count" USING btree ("recorded_by","occurred_at");--> statement-breakpoint
CREATE INDEX "stock_count_line_count_idx" ON "stock_count_line" USING btree ("stock_count_id");--> statement-breakpoint
ALTER TABLE "residue_shipment" ADD CONSTRAINT "residue_shipment_confirmed_by_user_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;