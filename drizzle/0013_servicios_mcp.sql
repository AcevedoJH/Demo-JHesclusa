CREATE TABLE "servicios_mcp" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"url_admin" text NOT NULL,
	"url_mcp" text NOT NULL,
	"secreto_maestro_cifrado" text NOT NULL,
	"rotado_en" text,
	"version" integer DEFAULT 1 NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "servicios_mcp_slug" ON "servicios_mcp" USING btree ("slug");