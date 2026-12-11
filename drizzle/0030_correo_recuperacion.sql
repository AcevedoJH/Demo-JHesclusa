ALTER TABLE "user" ADD COLUMN "correo_recuperacion" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "correo_recuperacion_verificado" boolean DEFAULT false NOT NULL;