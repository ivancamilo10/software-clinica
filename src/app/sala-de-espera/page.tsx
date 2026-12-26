import type { Metadata } from "next";
import { Suspense } from "react";
import { PantallaSala } from "@/components/pantalla-sala";
import { requerir } from "@/lib/auth";
import { getPantalla } from "@/lib/pantalla";
import { requerirSede } from "@/lib/sede";

export const metadata: Metadata = { title: "Sala de espera", robots: { index: false } };

async function Contenido() {
  await requerir("agenda");
  await requerirSede();
  return <PantallaSala datos={await getPantalla()} />;
}

export default function SalaDeEsperaPage() {
  return (
    <Suspense fallback={<div className="h-dvh bg-frame" />}>
      <Contenido />
    </Suspense>
  );
}
