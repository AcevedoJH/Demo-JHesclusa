ALTER TABLE "user" ADD COLUMN "ultimo_acceso_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "aviso_inactividad_en" timestamp with time zone;
-- Cuentas ya existentes: su último acceso conocido es la sesión o el token de gateway más recientes; si no hay
-- ninguno (sesión borrada), la fecha de creación. Así nadie aparece como «inactivo desde siempre» el día que esto
-- se despliega.
--> statement-breakpoint
UPDATE "user" u SET "ultimo_acceso_en" = greatest(
  u."created_at",
  coalesce((SELECT max(s."updated_at") FROM "session" s WHERE s."user_id" = u."id"), u."created_at"),
  coalesce((SELECT max(t."ultimo_uso") FROM "tokens_gateway" t WHERE t."propietario" = u."id"), u."created_at")
)
-- Solo cuentas activas: las suspendidas o bloqueadas son intocables (trigger 0018) y quedan fuera de este proceso.
WHERE u."estado" = 'active';
