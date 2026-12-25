ALTER TABLE "tentativas_login" DROP CONSTRAINT "tentativas_login_pkey";--> statement-breakpoint
ALTER TABLE "tentativas_login" ADD COLUMN "origem" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "tentativas_login" ADD CONSTRAINT "tentativas_login_email_origem_pk" PRIMARY KEY("email","origem");
