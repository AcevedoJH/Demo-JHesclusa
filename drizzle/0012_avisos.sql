CREATE TABLE "avisos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"propietario" text NOT NULL,
	"clave" text NOT NULL,
	"tipo" text NOT NULL,
	"severidad" text NOT NULL,
	"datos" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"visto_en" timestamp with time zone,
	"descartado_en" timestamp with time zone,
	"resuelto_en" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "avisos" ADD CONSTRAINT "avisos_propietario_user_id_fk" FOREIGN KEY ("propietario") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "avisos_activo_unico" ON "avisos" USING btree ("propietario","clave") WHERE "avisos"."resuelto_en" is null;--> statement-breakpoint
CREATE INDEX "avisos_propietario" ON "avisos" USING btree ("propietario");