CREATE TABLE "declaraciones_confianza" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario" text NOT NULL,
	"secuencia" integer NOT NULL,
	"servidor_id" text NOT NULL,
	"servidor_nombre" text NOT NULL,
	"url_canonica" text NOT NULL,
	"host" text NOT NULL,
	"texto_version" text NOT NULL,
	"texto_sha256" text NOT NULL,
	"terminos_version" text NOT NULL,
	"confirmado_con" text NOT NULL,
	"sesion_id" text,
	"ip" text,
	"user_agent" text,
	"aceptada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"huella_herramientas" text,
	"motivo" text DEFAULT 'alta' NOT NULL,
	"revocada_en" timestamp with time zone,
	"sello_previo" text NOT NULL,
	"record_hmac" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hosts_bloqueados" (
	"host" text PRIMARY KEY NOT NULL,
	"motivo" text DEFAULT '' NOT NULL,
	"bloqueado_por" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "servidores_mcp" ALTER COLUMN "url_admin" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ALTER COLUMN "token_admin_cifrado" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "host" text;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "url_canonica" text;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "huella_herramientas" text;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "requiere_reconfirmacion" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "desactivado_por_titular" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "declaraciones_usuario_secuencia" ON "declaraciones_confianza" USING btree ("usuario","secuencia");--> statement-breakpoint
-- Las declaraciones de confianza son de SOLO AÑADIR (doc 12 §4): ni DELETE ni TRUNCATE; el único UPDATE
-- permitido es poner `revocada_en` UNA vez (cuando se quita el servidor). Cualquier otro cambio falla,
-- aunque venga de un error de código. No hay excepción de retención: se conservan mientras exista el servicio.
CREATE OR REPLACE FUNCTION declaraciones_solo_anadir() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.revocada_en IS NULL
     AND (to_jsonb(NEW) - 'revocada_en') = (to_jsonb(OLD) - 'revocada_en') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Las declaraciones de confianza son de solo añadir: no se permite %', TG_OP;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER declaraciones_sin_cambios
  BEFORE UPDATE OR DELETE ON declaraciones_confianza
  FOR EACH ROW EXECUTE FUNCTION declaraciones_solo_anadir();
--> statement-breakpoint
CREATE TRIGGER declaraciones_sin_vaciar
  BEFORE TRUNCATE ON declaraciones_confianza
  FOR EACH STATEMENT EXECUTE FUNCTION declaraciones_solo_anadir();
