CREATE TABLE "actividad_gateway" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cuando" timestamp with time zone DEFAULT now() NOT NULL,
	"propietario" text NOT NULL,
	"servidor" uuid NOT NULL,
	"token" uuid NOT NULL,
	"accion" text NOT NULL,
	"herramienta" text,
	"resultado" text NOT NULL,
	"duracion_ms" integer,
	"codigo" text
);
--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "herramientas_permitidas" text[];--> statement-breakpoint
ALTER TABLE "actividad_gateway" ADD CONSTRAINT "actividad_gateway_propietario_user_id_fk" FOREIGN KEY ("propietario") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "actividad_gateway_servidor_cuando" ON "actividad_gateway" USING btree ("propietario","servidor","cuando","id");