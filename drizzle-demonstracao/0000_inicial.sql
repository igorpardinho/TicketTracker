CREATE TABLE "modelos" (
	"banco" text PRIMARY KEY NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	"ativo" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visitas" (
	"codigo_hash" text PRIMARY KEY NOT NULL,
	"banco" text NOT NULL,
	"modelo" text NOT NULL,
	"origem" text NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"pronta" boolean DEFAULT false NOT NULL,
	"encerrada_em" timestamp with time zone,
	CONSTRAINT "visitas_banco_unique" UNIQUE("banco")
);
--> statement-breakpoint
ALTER TABLE "visitas" ADD CONSTRAINT "visitas_modelo_modelos_banco_fk" FOREIGN KEY ("modelo") REFERENCES "public"."modelos"("banco") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "modelos_ativo_unico" ON "modelos" USING btree ("ativo") WHERE "modelos"."ativo";--> statement-breakpoint
CREATE INDEX "visitas_origem_idx" ON "visitas" USING btree ("origem","criada_em");--> statement-breakpoint
CREATE INDEX "visitas_expira_em_idx" ON "visitas" USING btree ("expira_em");