CREATE TABLE "servidores_mcp" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"propietario" text NOT NULL,
	"nombre" text NOT NULL,
	"slug" text NOT NULL,
	"origen" text DEFAULT 'platform' NOT NULL,
	"tipo" text DEFAULT 'approval-queue' NOT NULL,
	"transporte" text DEFAULT 'sse' NOT NULL,
	"url_admin" text NOT NULL,
	"token_admin_cifrado" text NOT NULL,
	"version_contrato" text DEFAULT '1' NOT NULL,
	"token_externo_emitido_en" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD CONSTRAINT "servidores_mcp_propietario_user_id_fk" FOREIGN KEY ("propietario") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "servidores_mcp_propietario_slug" ON "servidores_mcp" USING btree ("propietario","slug");