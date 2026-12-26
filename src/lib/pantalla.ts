import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db";
import { leerConfig } from "./configuracion";
import { nombreDiscreto } from "./despues-cita-reglas";
import { filas } from "./facturacion";
import { hoyISO, rangoDia } from "./fechas";
import { modo, proveedorWhatsapp } from "./modos";
import { estadoPuente } from "./puente";
import { getVitrina } from "./vitrina";
import { tiempoEntre } from "./zonas-foto";

export type Llamado = { id: number; nombre: string; lugar: string };

/** Quiénes están pasando a consulta en la sede. Sólo el primer nombre y una inicial: la pantalla la ve toda la sala. */
export async function getLlamados(sedeId: number): Promise<Llamado[]> {
  await connection();
  if (!(await leerConfig("pantalla")).llamados) return [];
  const { inicio, fin } = rangoDia(hoyISO());
  const r = filas<{ id: number; nombres: string; apellidos: string; sala: string | null; profesional: string }>(
    await db.execute(sql`
      select t.id, p.nombres, p.apellidos, s.nombre as sala, pr.nombre as profesional
      from turnos t join pacientes p on p.id = t.paciente_id join profesionales pr on pr.id = t.profesional_id left join salas s on s.id = t.sala_id
      where t.sede_id = ${sedeId} and t.estado = 'en_atencion' and t.inicio >= ${inicio.toISOString()} and t.inicio < ${fin.toISOString()}
      order by t.inicio`),
  );
  return r.map((x) => ({ id: x.id, nombre: nombreDiscreto(x.nombres, x.apellidos), lugar: x.sala ?? `Consulta con ${x.profesional}` }));
}

/** El número del consultorio: el que se escribió en la configuración o el que está vinculado por QR. */
async function numeroDeLaConsulta(escrito: string) {
  if (escrito) return escrito;
  if (proveedorWhatsapp() !== "qr" || modo("whatsapp") !== "real") return null;
  const s = await estadoPuente({ espera: 3_000 }).catch(() => null);
  return s?.estado === "conectado" && /^\d{8,15}$/.test(s.numero) ? s.numero : null;
}

export async function getPantalla() {
  await connection();
  const c = await leerConfig("pantalla");
  const [casos, numero] = await Promise.all([c.vitrina ? getVitrina() : [], numeroDeLaConsulta(c.whatsapp)]);
  return {
    voz: c.voz,
    mensajes: c.mensajes,
    casos: casos.slice(0, 20).map((x) => ({ id: x.id, titulo: x.titulo, antesId: x.antesId, despuesId: x.despuesId, tiempo: tiempoEntre(x.antesFecha, x.despuesFecha) })),
    qr: numero ? await QRCode.toDataURL(`https://wa.me/${numero}?text=${encodeURIComponent("Ya llegué")}`, { margin: 1, width: 640 }) : null,
  };
}
export type DatosPantalla = Awaited<ReturnType<typeof getPantalla>>;
