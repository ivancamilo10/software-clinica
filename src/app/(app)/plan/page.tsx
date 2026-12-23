import type { Metadata } from "next";
import { connection } from "next/server";
import { Check, Minus } from "@/components/iconos";
import { requerir } from "@/lib/auth";
import { incluye, MODULOS, planActivo, PLANES, type Modulo, type Plan } from "@/lib/plan";
import { fmtMoneda } from "@/lib/fechas";
import { Aviso, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Tu plan" };

export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  await connection();
  await requerir("guia");
  const { modulo } = await searchParams;
  const activo = planActivo();
  const bloqueado = typeof modulo === "string" && modulo in MODULOS && !incluye(activo, modulo as Modulo) ? MODULOS[modulo as Modulo] : null;
  const planes = Object.keys(PLANES) as Plan[];
  return (
    <div className="max-w-4xl">
      <PageHeader title="Tu plan" subtitle="WhatsApp, IA, Factus y el alojamiento se pagan aparte, según lo que uses." />
      {bloqueado && (
        <Aviso tono="aviso" className="mb-5">
          «{bloqueado.nombre}» hace parte del plan Avanzado. Para activarlo, habla con quien administra el sistema.
        </Aviso>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[600px]">
          <thead>
            <tr className="border-b border-line align-top">
              <th className="p-5 text-left font-medium text-muted">Módulo</th>
              {planes.map((p) => (
                <th key={p} className={`w-52 p-5 text-left ${p === activo ? "bg-brand-50" : ""}`}>
                  <span className="block text-lg font-semibold">{PLANES[p].nombre}</span>
                  <span className="block text-sm font-normal">{fmtMoneda(PLANES[p].mes)} al mes</span>
                  <span className="block text-[13px] font-normal text-muted">o {fmtMoneda(PLANES[p].anio)} al año</span>
                  {p === activo && <span className="mt-1 block text-sm font-semibold text-brand">Tu plan actual</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(Object.keys(MODULOS) as Modulo[]).map((m) => (
              <tr key={m} className="border-b border-line last:border-0">
                <td className="px-5 py-3">
                  <span className="block font-semibold">{MODULOS[m].nombre}</span>
                  <span className="text-[13px] text-muted">{MODULOS[m].detalle}</span>
                </td>
                {planes.map((p) => (
                  <td key={p} className={`px-5 py-3 ${p === activo ? "bg-brand-50" : ""}`}>
                    {incluye(p, m) ? <Check size={18} className="text-brand" aria-label="Incluido" /> : <Minus size={18} className="text-faint" aria-label="No incluido" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
