-- Permisos de administrador delegado POR ÁREA Y NIVEL (18/12/2026, doc 20 §3.10):
--   antes:  moderation | invitations
--   ahora:  users_view | users_manage | moderation_view | moderation_manage | invitations_send | invitations_manage
-- «Gestionar» incluye el nivel de abajo y así se guarda. Lo que ya existía conserva EXACTAMENTE lo que podía hacer:
--   moderation  → moderation_view + moderation_manage   (hoy ya puede decidir denuncias)
--   invitations → invitations_send + invitations_manage (hoy ya puede revocar y borrar)
-- Hay que quitar la restricción antigua y desactivar un momento el disparador de «solo añadir» (esta es la única
-- vez que se reescribe lo ya concedido: se traduce el vocabulario, no se cambia lo que nadie puede hacer).
ALTER TABLE "admin_grants" DISABLE TRIGGER "admin_grants_sin_cambios";--> statement-breakpoint
ALTER TABLE "admin_grants" DROP CONSTRAINT "admin_grants_permisos_validos";--> statement-breakpoint
UPDATE "admin_grants" SET "permisos" =
  (CASE WHEN 'moderation' = ANY("permisos") THEN ARRAY['moderation_view', 'moderation_manage'] ELSE ARRAY[]::text[] END)
  || (CASE WHEN 'invitations' = ANY("permisos") THEN ARRAY['invitations_send', 'invitations_manage'] ELSE ARRAY[]::text[] END);--> statement-breakpoint
ALTER TABLE "admin_grants" ADD CONSTRAINT "admin_grants_permisos_validos" CHECK (cardinality("admin_grants"."permisos") between 1 and 6 and "admin_grants"."permisos" <@ array['users_view', 'users_manage', 'moderation_view', 'moderation_manage', 'invitations_send', 'invitations_manage']::text[]);--> statement-breakpoint
ALTER TABLE "admin_grants" ENABLE TRIGGER "admin_grants_sin_cambios";--> statement-breakpoint
-- Invitaciones pendientes de un administrador: llevan los permisos que se le darán al registrarse.
UPDATE "invitaciones" SET "permisos_admin" =
  (CASE WHEN 'moderation' = ANY("permisos_admin") THEN ARRAY['moderation_view', 'moderation_manage'] ELSE ARRAY[]::text[] END)
  || (CASE WHEN 'invitations' = ANY("permisos_admin") THEN ARRAY['invitations_send', 'invitations_manage'] ELSE ARRAY[]::text[] END)
  WHERE "permisos_admin" <> '{}'::text[];
