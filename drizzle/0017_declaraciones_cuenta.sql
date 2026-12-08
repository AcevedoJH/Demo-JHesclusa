CREATE TABLE "declaraciones_cuenta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cuenta" text NOT NULL,
	"medida" uuid NOT NULL,
	"texto" text NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "declaraciones_cuenta_largo" CHECK (char_length("declaraciones_cuenta"."texto") between 20 and 2000)
);
--> statement-breakpoint
ALTER TABLE "declaraciones_cuenta" ADD CONSTRAINT "declaraciones_cuenta_cuenta_user_id_fk" FOREIGN KEY ("cuenta") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "declaraciones_cuenta_por_cuenta" ON "declaraciones_cuenta" USING btree ("cuenta","creada_en");