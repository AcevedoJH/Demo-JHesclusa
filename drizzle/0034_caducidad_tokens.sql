ALTER TABLE "servidores_mcp" ADD COLUMN "token_externo_vigencia_dias" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "token_externo_aviso_dias" integer;--> statement-breakpoint
ALTER TABLE "tokens_gateway" ADD COLUMN "expira_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tokens_gateway" ADD COLUMN "aviso_dias" integer;