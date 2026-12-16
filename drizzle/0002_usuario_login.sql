ALTER TABLE "usuarios" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "usuario" varchar(40);--> statement-breakpoint
-- Usuarios existentes: el nombre de ingreso sale de la parte del correo antes de la @
UPDATE "usuarios" SET "usuario" = lower(split_part("email", '@', 1)) WHERE "usuario" IS NULL;--> statement-breakpoint
ALTER TABLE "usuarios" ALTER COLUMN "usuario" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_usuario_unique" UNIQUE("usuario");
