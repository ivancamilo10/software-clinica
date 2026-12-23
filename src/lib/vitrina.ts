import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { filas } from "./facturacion";

export type CasoVitrina = { id: number; pacienteId: number; titulo: string; antesId: number; despuesId: number; antesFecha: string; despuesFecha: string };

/** Casos que hoy se pueden mostrar. Si el paciente revoca la autorización de difusión, el suyo sale solo. */
export async function getVitrina(pacienteId?: number): Promise<CasoVitrina[]> {
  await connection();
  const r = filas<CasoVitrina>(
    await db.execute(sql`
      select c.id, c.paciente_id as "pacienteId", c.titulo, c.antes_id as "antesId", c.despues_id as "despuesId", a.fecha as "antesFecha", d.fecha as "despuesFecha"
      from casos_vitrina c
      join fotos_paciente a on a.id = c.antes_id
      join fotos_paciente d on d.id = c.despues_id
      join lateral (
        select f.id, f.decision from consentimientos_firmados f where f.paciente_id = c.paciente_id and f.tipo = 'difusion' order by f.fecha desc, f.id desc limit 1
      ) aut on aut.decision = 'acepta' and not exists (select 1 from consentimiento_revocatorias v where v.consentimiento_id = aut.id)
      where c.retirado_en is null ${pacienteId ? sql`and c.paciente_id = ${pacienteId}` : sql``}
      order by c.creado_en desc limit 200`),
  );
  return r.map((x) => ({ ...x, antesFecha: new Date(x.antesFecha).toISOString(), despuesFecha: new Date(x.despuesFecha).toISOString() }));
}
