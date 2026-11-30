CREATE TABLE "tokens_gateway" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"propietario" text NOT NULL,
	"nombre" text NOT NULL,
	"huella" text NOT NULL,
	"todos" boolean DEFAULT false NOT NULL,
	"servidores" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"clave_idempotencia" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_uso" timestamp with time zone,
	"revocado_en" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "tokens_gateway" ADD CONSTRAINT "tokens_gateway_propietario_user_id_fk" FOREIGN KEY ("propietario") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tokens_gateway_huella" ON "tokens_gateway" USING btree ("huella");--> statement-breakpoint
CREATE UNIQUE INDEX "tokens_gateway_idempotencia" ON "tokens_gateway" USING btree ("propietario","clave_idempotencia");