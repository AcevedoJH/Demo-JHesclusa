CREATE TABLE "cambios_correo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"correo_antiguo" text NOT NULL,
	"correo_nuevo" text NOT NULL,
	"token_confirmar_hash" text NOT NULL,
	"token_revertir_hash" text,
	"estado" text DEFAULT 'pending' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL,
	"confirmado_en" timestamp with time zone,
	"revertir_hasta" timestamp with time zone,
	CONSTRAINT "cambios_correo_token_confirmar_hash_unique" UNIQUE("token_confirmar_hash"),
	CONSTRAINT "cambios_correo_token_revertir_hash_unique" UNIQUE("token_revertir_hash"),
	CONSTRAINT "cambios_correo_estado_valido" CHECK ("cambios_correo"."estado" in ('pending', 'confirmed'))
);
--> statement-breakpoint
ALTER TABLE "cambios_correo" ADD CONSTRAINT "cambios_correo_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cambios_correo_usuario" ON "cambios_correo" USING btree ("user_id");