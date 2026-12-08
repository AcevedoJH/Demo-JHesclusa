CREATE TABLE "declaraciones_edad" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cuenta" text NOT NULL,
	"fecha_nacimiento" text NOT NULL,
	"declarada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"version_terminos" text NOT NULL,
	"version_privacidad" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text,
	"huella_correo" text NOT NULL,
	"token_hash" text NOT NULL,
	"codigo_hmac" text NOT NULL,
	"rol" text DEFAULT 'user' NOT NULL,
	"permisos_admin" text[] DEFAULT '{}'::text[] NOT NULL,
	"admin_caduca_en" timestamp with time zone,
	"creada_por" text NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL,
	"estado" text DEFAULT 'pending' NOT NULL,
	"intentos" integer DEFAULT 0 NOT NULL,
	"envios" integer DEFAULT 1 NOT NULL,
	"ultimo_envio_en" timestamp with time zone DEFAULT now() NOT NULL,
	"usada_por" text,
	"usada_en" timestamp with time zone,
	"nota" text,
	CONSTRAINT "invitaciones_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invitaciones_estado_valido" CHECK ("invitaciones"."estado" in ('pending', 'used', 'expired', 'revoked', 'locked')),
	CONSTRAINT "invitaciones_rol_valido" CHECK ("invitaciones"."rol" in ('user', 'admin')),
	CONSTRAINT "invitaciones_nota_larga" CHECK ("invitaciones"."nota" is null or char_length("invitaciones"."nota") <= 200)
);
--> statement-breakpoint
CREATE INDEX "invitaciones_por_estado" ON "invitaciones" USING btree ("estado","caduca_en");--> statement-breakpoint
CREATE INDEX "invitaciones_por_huella" ON "invitaciones" USING btree ("huella_correo");