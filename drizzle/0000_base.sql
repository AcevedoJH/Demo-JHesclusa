CREATE TABLE "auditoria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cuando" timestamp with time zone DEFAULT now() NOT NULL,
	"propietario" text,
	"actor" text NOT NULL,
	"accion" text NOT NULL,
	"servidor" text,
	"referencia" text,
	"detalles" jsonb,
	"ip" text
);
--> statement-breakpoint
CREATE TABLE "claves_datos" (
	"id" text PRIMARY KEY NOT NULL,
	"clave_envuelta" text NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL
);
