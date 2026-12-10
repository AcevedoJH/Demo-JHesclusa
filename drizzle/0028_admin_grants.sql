CREATE TABLE "admin_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"permisos" text[] NOT NULL,
	"concedida_por" text NOT NULL,
	"concedida_en" timestamp with time zone DEFAULT now() NOT NULL,
	"caduca_en" timestamp with time zone,
	"revocada_en" timestamp with time zone,
	"revocada_por" text,
	"nota" text,
	CONSTRAINT "admin_grants_permisos_validos" CHECK (cardinality("admin_grants"."permisos") between 1 and 2 and "admin_grants"."permisos" <@ array['moderation', 'invitations']::text[]),
	CONSTRAINT "admin_grants_revocacion_coherente" CHECK (("admin_grants"."revocada_en" is null) = ("admin_grants"."revocada_por" is null))
);
--> statement-breakpoint
CREATE INDEX "admin_grants_por_persona" ON "admin_grants" USING btree ("user_id","concedida_en");
--> statement-breakpoint
-- DE SOLO AÑADIR: ni DELETE ni TRUNCATE; el único UPDATE posible es REVOCAR una concesión vigente
-- (rellenar `revocada_en` y `revocada_por` una vez; nada más puede cambiar).
CREATE OR REPLACE FUNCTION admin_grants_solo_anadir() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.revocada_en IS NULL
     AND NEW.revocada_en IS NOT NULL
     AND NEW.id = OLD.id
     AND NEW.user_id = OLD.user_id
     AND NEW.permisos = OLD.permisos
     AND NEW.concedida_por = OLD.concedida_por
     AND NEW.concedida_en = OLD.concedida_en
     AND NEW.caduca_en IS NOT DISTINCT FROM OLD.caduca_en
     AND NEW.nota IS NOT DISTINCT FROM OLD.nota THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Los permisos de administración son de solo añadir (solo se puede revocar): no se permite %', TG_OP;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER admin_grants_sin_cambios
  BEFORE UPDATE OR DELETE ON admin_grants
  FOR EACH ROW EXECUTE FUNCTION admin_grants_solo_anadir();
--> statement-breakpoint
CREATE TRIGGER admin_grants_sin_vaciar
  BEFORE TRUNCATE ON admin_grants
  FOR EACH STATEMENT EXECUTE FUNCTION admin_grants_solo_anadir();
