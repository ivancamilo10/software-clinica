CREATE TABLE "fotos_practica" (
	"id" serial PRIMARY KEY NOT NULL,
	"usuario_id" integer NOT NULL,
	"tipo" varchar(10) NOT NULL,
	"zona" varchar(120),
	"datos" text NOT NULL,
	"miniatura" text NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fotos_practica" ADD CONSTRAINT "fotos_practica_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fotos_practica_usuario_idx" ON "fotos_practica" USING btree ("usuario_id","fecha");
--> statement-breakpoint
ALTER TABLE "fotos_practica" ENABLE ROW LEVEL SECURITY;
