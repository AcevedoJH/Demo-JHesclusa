CREATE TABLE "correos_bloqueados" (
	"huella" text PRIMARY KEY NOT NULL,
	"categoria" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medidas_cuenta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cuenta" text NOT NULL,
	"huella_correo" text NOT NULL,
	"tipo" text NOT NULL,
	"categoria" text,
	"explicacion" text,
	"nota_interna" text,
	"estado_anterior" text NOT NULL,
	"estado_nuevo" text,
	"avisos_n" integer DEFAULT 0 NOT NULL,
	"actor" text NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medidas_tipo_valido" CHECK ("medidas_cuenta"."tipo" in ('suspend', 'reactivate', 'block', 'delete')),
	CONSTRAINT "medidas_estado_valido" CHECK ("medidas_cuenta"."estado_anterior" in ('active', 'suspended', 'blocked')
        and ("medidas_cuenta"."estado_nuevo" is null or "medidas_cuenta"."estado_nuevo" in ('active', 'suspended', 'blocked')))
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "estado" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "avisos_n" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "ultimo_aviso_en" timestamp with time zone;--> statement-breakpoint
-- Relleno ANTES de las restricciones: una cuenta que ya tenía fecha de suspensión (0011) pasa a `suspended`.
UPDATE "user" SET "estado" = 'suspended' WHERE "suspendido_en" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "medidas_cuenta_por_cuenta" ON "medidas_cuenta" USING btree ("cuenta","creada_en");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_estado_valido" CHECK ("user"."estado" in ('active', 'suspended', 'blocked'));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_avisos_rango" CHECK ("user"."avisos_n" between 0 and 3);--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_estado_coherente" CHECK (("user"."estado" = 'active') = ("user"."suspendido_en" is null));--> statement-breakpoint
-- El historial de medidas es de SOLO AÑADIR (como la auditoría, 0001): ni UPDATE ni DELETE ni TRUNCATE.
-- Única excepción: la tarea de retención (12 meses) activa `SET LOCAL jah.retencion = 'on'` para borrar filas antiguas.
CREATE OR REPLACE FUNCTION medidas_cuenta_solo_anadir() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('jah.retencion', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'El historial de medidas es de solo añadir: no se permite %', TG_OP;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER medidas_cuenta_sin_cambios
  BEFORE UPDATE OR DELETE ON medidas_cuenta
  FOR EACH ROW EXECUTE FUNCTION medidas_cuenta_solo_anadir();
--> statement-breakpoint
CREATE TRIGGER medidas_cuenta_sin_vaciar
  BEFORE TRUNCATE ON medidas_cuenta
  FOR EACH STATEMENT EXECUTE FUNCTION medidas_cuenta_solo_anadir();
