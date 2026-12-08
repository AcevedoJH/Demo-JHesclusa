ALTER TABLE "servidores_mcp" ADD COLUMN "servicio_id" uuid;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD COLUMN "perfil_mcp" text;--> statement-breakpoint
ALTER TABLE "servidores_mcp" ADD CONSTRAINT "servidores_mcp_servicio_id_servicios_mcp_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios_mcp"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "servidores_mcp_multiuso_nombre" ON "servidores_mcp" USING btree ("propietario",lower("nombre")) WHERE "servidores_mcp"."tipo" = 'multipurpose';--> statement-breakpoint
CREATE UNIQUE INDEX "servidores_mcp_perfil_mcp" ON "servidores_mcp" USING btree ("servicio_id","perfil_mcp") WHERE "servidores_mcp"."perfil_mcp" is not null;