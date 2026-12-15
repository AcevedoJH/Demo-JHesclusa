CREATE TABLE "cuentas_vinculadas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"proveedor" text NOT NULL,
	"id_externo" text NOT NULL,
	"correo_proveedor" text,
	"correo_verificado" boolean DEFAULT false NOT NULL,
	"vinculada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_uso_en" timestamp with time zone,
	CONSTRAINT "cuentas_vinculadas_proveedor_valido" CHECK ("cuentas_vinculadas"."proveedor" in ('google', 'microsoft', 'github')),
	CONSTRAINT "cuentas_vinculadas_id_largo" CHECK (char_length("cuentas_vinculadas"."id_externo") between 1 and 255),
	CONSTRAINT "cuentas_vinculadas_correo_largo" CHECK ("cuentas_vinculadas"."correo_proveedor" is null or char_length("cuentas_vinculadas"."correo_proveedor") <= 320)
);
--> statement-breakpoint
ALTER TABLE "cuentas_vinculadas" ADD CONSTRAINT "cuentas_vinculadas_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cuentas_vinculadas_proveedor_id" ON "cuentas_vinculadas" USING btree ("proveedor","id_externo");--> statement-breakpoint
CREATE UNIQUE INDEX "cuentas_vinculadas_usuario_proveedor" ON "cuentas_vinculadas" USING btree ("user_id","proveedor");