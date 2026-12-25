CREATE TYPE "public"."perfil" AS ENUM('solicitante', 'atendente', 'admin');--> statement-breakpoint
CREATE TYPE "public"."status_chamado" AS ENUM('aberto', 'em_andamento', 'resolvido', 'fechado');--> statement-breakpoint
CREATE TABLE "chamados" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "chamados_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"titulo" text NOT NULL,
	"descricao" text NOT NULL,
	"status" "status_chamado" DEFAULT 'aberto' NOT NULL,
	"data_criacao" timestamp with time zone DEFAULT now() NOT NULL,
	"usuario_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usuarios_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" text NOT NULL,
	"email" varchar(255) NOT NULL,
	"perfil" "perfil" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chamados" ADD CONSTRAINT "chamados_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chamados_usuario_id_idx" ON "chamados" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "usuarios_email_unico" ON "usuarios" USING btree (lower("email"));