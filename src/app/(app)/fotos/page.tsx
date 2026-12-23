import type { Metadata } from "next";
import Link from "next/link";
import { requerir } from "@/lib/auth";
import { pacientePorId } from "@/lib/buscar-actions";
import { pacientesDeHoy } from "@/lib/fotos";
import { datosFotos } from "@/lib/fotos-actions";
import { requerirSede } from "@/lib/sede";
import { PageHeader } from "@/components/ui";
import { CamaraFotos } from "@/components/camara-fotos";

export const metadata: Metadata = { title: "Fotos antes y después" };

export default async function FotosPage({ searchParams }: PageProps<"/fotos">) {
  const u = await requerir("fotos");
  const [{ paciente }, sede] = await Promise.all([searchParams, requerirSede()]);
  const [inicial, deHoy] = await Promise.all([
    typeof paciente === "string" && Number(paciente) ? pacientePorId(Number(paciente)) : null,
    pacientesDeHoy(sede.id, u.rol === "medico" ? u.profesionalId : null),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Fotos antes y después" subtitle="Elige al paciente, toca la zona y dispara. La foto queda en su ficha al instante." />
      {!inicial && (
        <p className="max-w-3xl">
          ¿Quieres probar antes?{" "}
          <Link href="/fotos/practica" className="font-semibold text-brand hover:underline">
            Practica con un paciente de ejemplo
          </Link>
        </p>
      )}
      <CamaraFotos key={inicial?.id ?? 0} inicial={inicial} datosIniciales={inicial && (await datosFotos(inicial.id))} deHoy={deHoy} />
    </div>
  );
}
