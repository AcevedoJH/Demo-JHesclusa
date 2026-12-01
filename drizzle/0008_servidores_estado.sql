ALTER TABLE "servidores_mcp" ADD COLUMN "categoria" text DEFAULT 'social' NOT NULL;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "conectado" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "desconectado_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "ultimo_estado" text;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "ultima_comprobacion" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "herramientas_n" integer;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "version_servidor" text;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;