import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { BotonImprimir } from "@/components/boton-imprimir";
import { ArrowLeft } from "@/components/iconos";
import { db, schema } from "@/db";
import { requerir } from "@/lib/auth";
import { fmtMoneda } from "@/lib/fechas";
import { getOrganizacion } from "@/lib/queries";

export const metadata: Metadata = { title: "Tarjeta de regalo" };

export default async function TarjetaPage({ params }: PageProps<"/tarjetas/[id]">) {
  await requerir("caja");
  await connection();
  const [[t], { org }] = await Promise.all([db.select().from(schema.tarjetasRegalo).where(eq(schema.tarjetasRegalo.id, Number((await params).id) || 0)), getOrganizacion()]);
  if (!t) notFound();
  const texto = `Hola, tienes una tarjeta de regalo de ${org?.nombre ?? "nuestra consulta"} por ${fmtMoneda(t.monto)}. Código: ${t.codigo}. ${t.mensaje ? `«${t.mensaje}» ` : ""}Preséntalo el día de tu cita.`;
  return (
    <div className="max-w-2xl space-y-6">
      <Link href={`/pacientes/${t.compradorId}/cuenta`} className="btn-ghost w-fit print:hidden">
        <ArrowLeft size={15} /> Volver al resumen financiero
      </Link>
      <article className="flex aspect-[8/5] flex-col justify-between rounded-2xl border border-line bg-white p-8 sm:p-10">
        <div className="flex items-start justify-between gap-6">
          <Image src="/logo.png" alt={org?.nombre ?? "Logo"} width={600} height={459} className="h-auto w-28 sm:w-36" />
          <p className="text-3xl font-semibold tabular-nums sm:text-5xl">{fmtMoneda(t.monto)}</p>
        </div>
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Un regalo para {t.para}</h1>
          {t.mensaje && <p className="mt-1 text-muted">{t.mensaje}</p>}
          <p className="mt-4 text-sm text-muted">
            Código <b className="ml-1 text-lg text-ink">{t.codigo}</b>
          </p>
          {(t.anulada || t.canjeadaEn) && <p className="mt-2 font-semibold text-danger">{t.anulada ? "Anulada" : "Ya se usó"}</p>}
        </div>
      </article>
      <div className="flex flex-wrap gap-3 print:hidden">
        <BotonImprimir />
        <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className="btn-ghost">
          Enviar por WhatsApp
        </a>
      </div>
    </div>
  );
}
