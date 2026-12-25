ALTER TABLE "chamados" ADD COLUMN "chave_idempotencia" uuid;--> statement-breakpoint
ALTER TABLE "comentarios" ADD COLUMN "chave_idempotencia" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "chamados_chave_unica" ON "chamados" USING btree ("usuario_id","chave_idempotencia");--> statement-breakpoint
CREATE UNIQUE INDEX "comentarios_chave_unica" ON "comentarios" USING btree ("autor_id","chave_idempotencia");