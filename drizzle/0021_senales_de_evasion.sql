CREATE TABLE "huellas_penalizacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medida" uuid NOT NULL,
	"huella_ip" text NOT NULL,
	"huella_red" text NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "senales_evasion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cuenta" text NOT NULL,
	"medida" uuid NOT NULL,
	"nivel" text NOT NULL,
	"motivo" text NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"revisada_por" text,
	"revisada_en" timestamp with time zone,
	CONSTRAINT "senales_nivel_valido" CHECK ("senales_evasion"."nivel" in ('exact', 'network')),
	CONSTRAINT "senales_motivo_valido" CHECK ("senales_evasion"."motivo" in ('register', 'login'))
);
--> statement-breakpoint
ALTER TABLE "senales_evasion" ADD CONSTRAINT "senales_evasion_cuenta_user_id_fk" FOREIGN KEY ("cuenta") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "huellas_penalizacion_ip" ON "huellas_penalizacion" USING btree ("huella_ip");--> statement-breakpoint
CREATE INDEX "huellas_penalizacion_red" ON "huellas_penalizacion" USING btree ("huella_red");--> statement-breakpoint
CREATE UNIQUE INDEX "huellas_penalizacion_unica" ON "huellas_penalizacion" USING btree ("medida","huella_ip");--> statement-breakpoint
CREATE UNIQUE INDEX "senales_evasion_unica" ON "senales_evasion" USING btree ("cuenta","medida");