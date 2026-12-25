CREATE TABLE "tentativas_login" (
	"email" text PRIMARY KEY NOT NULL,
	"tentativas" integer NOT NULL,
	"expira_em" timestamp with time zone NOT NULL
);
