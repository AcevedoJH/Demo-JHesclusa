CREATE TABLE "abuse_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referencia" text NOT NULL,
	"contenido" text NOT NULL,
	"ubicacion" text NOT NULL,
	"motivo" text NOT NULL,
	"nombre" text,
	"correo" text,
	"buena_fe" boolean NOT NULL,
	"abuso_infantil" boolean DEFAULT false NOT NULL,
	"estado" text DEFAULT 'received' NOT NULL,
	"recibida_en" timestamp with time zone DEFAULT now() NOT NULL,
	"decidida_en" timestamp with time zone,
	CONSTRAINT "abuse_reports_referencia_unique" UNIQUE("referencia"),
	CONSTRAINT "denuncias_estado_valido" CHECK ("abuse_reports"."estado" in ('received', 'under_review', 'resolved', 'rejected')),
	CONSTRAINT "denuncias_buena_fe" CHECK ("abuse_reports"."buena_fe" = true),
	CONSTRAINT "denuncias_identidad" CHECK ("abuse_reports"."abuso_infantil" or ("abuse_reports"."nombre" is not null and "abuse_reports"."correo" is not null))
);
--> statement-breakpoint
CREATE TABLE "contact_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referencia" text NOT NULL,
	"tipo" text NOT NULL,
	"asunto" text NOT NULL,
	"mensaje" text NOT NULL,
	"correo" text NOT NULL,
	"estado" text DEFAULT 'received' NOT NULL,
	"recibida_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_messages_referencia_unique" UNIQUE("referencia"),
	CONSTRAINT "contacto_tipo_valido" CHECK ("contact_messages"."tipo" in ('doubt', 'problem', 'suggestion')),
	CONSTRAINT "contacto_estado_valido" CHECK ("contact_messages"."estado" in ('received', 'answered', 'archived'))
);
--> statement-breakpoint
CREATE INDEX "abuse_reports_por_fecha" ON "abuse_reports" USING btree ("recibida_en");--> statement-breakpoint
CREATE INDEX "contact_messages_por_fecha" ON "contact_messages" USING btree ("recibida_en");