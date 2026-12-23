import "server-only";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { filas } from "./facturacion";
import { modo } from "./modos";
import { moduloActivo } from "./plan";

export type PasoMarcha = { titulo: string; detalle: string; href: string; hecho: boolean };

/** Qué falta para atender de verdad. Se calcula mirando los datos: nadie tiene que marcar casillas. */
export async function puestaEnMarcha(): Promise<PasoMarcha[]> {
  await connection();
  const [r] = filas<Record<string, boolean>>(
    await db.execute(sql`select
      exists(select 1 from organizacion where nit is not null and telefono is not null) as org,
      exists(select 1 from profesionales where activo) and not exists(select 1 from profesionales where activo and coalesce(registro, '') = '') as registro,
      exists(select 1 from profesionales where activo and firma is not null) as firma,
      exists(select 1 from horarios) as horarios,
      exists(select 1 from bloqueos where tipo = 'feriado' and desde >= current_date) as festivos,
      exists(select 1 from salas where activa) as salas,
      exists(select 1 from tarifas t join servicios s on s.id = t.servicio_id where s.activo) as servicios,
      exists(select 1 from servicios where plantilla_consentimiento_id is not null) as consent,
      (select count(*) from wa_reglas where activa and validada_en is not null) >= 4 as faq,
      exists(select 1 from fe_rangos where activo) as rangos,
      exists(select 1 from configuracion where clave = 'emisor') as emisor,
      exists(select 1 from configuracion where clave = 'informeMensual' and valor like '%"activo":true%') as informe,
      (select count(*) from usuarios where activo) >= 2 as equipo`),
  );
  return [
    { titulo: "Datos de la consulta", detalle: "NIT, teléfono, dirección y código de prestador.", href: "/organizacion", hecho: r.org },
    { titulo: "Registro de cada profesional", detalle: "Sin registro médico o tarjeta profesional no se puede firmar.", href: "/profesionales", hecho: r.registro },
    { titulo: "Firma digitalizada", detalle: "Se estampa en cada consulta.", href: "/profesionales", hecho: r.firma },
    { titulo: "Horarios de atención", detalle: "De ahí salen las horas que se ofrecen.", href: "/disponibilidad", hecho: r.horarios },
    { titulo: "Festivos de Colombia", detalle: "Se cargan con un clic.", href: "/disponibilidad", hecho: r.festivos },
    { titulo: "Consultorios y cabinas", detalle: "Para que dos citas no usen la misma sala.", href: "/salas", hecho: r.salas },
    { titulo: "Servicios con precio", detalle: "Consulta, láser, toxina, rellenos…", href: "/convenios", hecho: r.servicios },
    { titulo: "Consentimientos por procedimiento", detalle: "Revisa los textos con tu asesor jurídico y asígnalos.", href: "/salas", hecho: r.consent },
    { titulo: "Usuarios del equipo", detalle: "Cada persona con su propio ingreso.", href: "/usuarios", hecho: r.equipo },
    ...(moduloActivo("whatsapp")
      ? [
          { titulo: "Preguntas frecuentes", detalle: "Al menos cuatro respuestas validadas para el asistente.", href: "/chat/faq", hecho: r.faq },
          { titulo: "WhatsApp conectado", detalle: "Número dedicado, vinculado con el código QR.", href: "/chat/conexion", hecho: modo("whatsapp") === "real" },
        ]
      : []),
    { titulo: "Numeración de la DIAN", detalle: "Datos fiscales y rango autorizado.", href: "/factura-electronica/configuracion", hecho: r.rangos && r.emisor },
    { titulo: "Factus conectado", detalle: "Credenciales para emitir facturas reales.", href: "/factura-electronica/configuracion", hecho: modo("factus") === "real" },
    { titulo: "Informe mensual por correo", detalle: "A qué correo se envía cada mes cuánto se generó y cuántos pacientes se atendieron.", href: "/informe-mensual", hecho: r.informe && modo("correo") === "real" },
    { titulo: "Reporte al Ministerio (RDA)", detalle: "La Resolución 1888 de 2025 pide enviar el resumen de cada atención al nodo nacional. Falta el registro del prestador y sus credenciales: el sistema prepara el archivo, pero todavía no lo envía.", href: "/organizacion", hecho: false },
    ...(moduloActivo("ia") ? [{ titulo: "Inteligencia artificial conectada", detalle: "Clave del proveedor, para el dictado y los resúmenes.", href: "/ayuda", hecho: modo("ia") === "real" }] : []),
  ];
}
