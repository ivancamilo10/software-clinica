import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Galeria } from "@/components/galeria";
import { Camera, Search } from "@/components/iconos";
import { Empty, PageHeader, Paginas } from "@/components/ui";
import { normalizar } from "@/lib/asistente-nlu";
import { requerir } from "@/lib/auth";
import { fmtFecha } from "@/lib/fechas";
import { getGaleria } from "@/lib/resultados";
import { claveZona } from "@/lib/zonas-foto";

export const metadata: Metadata = { title: "Galería" };

const POR_PAGINA = 24;

export default async function GaleriaPage({ searchParams }: PageProps<"/galeria">) {
  await connection();
  const u = await requerir("fotos");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const zona = typeof sp.zona === "string" ? claveZona(sp.zona) : "";
  const todos = await getGaleria(u.rol === "medico" ? (u.profesionalId ?? -1) : null);

  const palabras = normalizar(q).split(/\s+/).filter(Boolean);
  const buscados = todos.filter((x) => {
    const texto = `${normalizar(x.antes.paciente)} ${normalizar(x.antes.documento)}`;
    return palabras.every((p) => texto.includes(p));
  });
  const zonas = new Map<string, { nombre: string; n: number }>();
  for (const x of buscados) zonas.set(claveZona(x.zona), { nombre: x.zona, n: (zonas.get(claveZona(x.zona))?.n ?? 0) + 1 });
  const casos = zona ? buscados.filter((x) => claveZona(x.zona) === zona) : buscados;
  const pagina = Math.min(Math.max(1, Math.floor(Number(sp.pagina)) || 1), Math.max(1, Math.ceil(casos.length / POR_PAGINA)));
  const enlace = (z: string, n = 1) => {
    const p = new URLSearchParams({ ...(q && { q }), ...(z && { zona: z }), ...(n > 1 && { pagina: String(n) }) }).toString();
    return p ? `/galeria?${p}` : "/galeria";
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Galería"
        subtitle={`El antes y después de ${u.rol === "medico" ? "tus" : "todos los"} pacientes. Toca un caso para comparar las fotos.`}
        action={
          <Link href="/fotos" className="btn-primary">
            <Camera size={18} /> Tomar foto
          </Link>
        }
      />
      {todos.length === 0 ? (
        <div className="card">
          <Empty>Todavía no hay ningún antes y después. Aparecen solos cuando una zona del paciente tiene las dos fotos.</Empty>
        </div>
      ) : (
        <>
          <form className="flex max-w-md items-center gap-2" role="search">
            <input key={q} name="q" defaultValue={q} placeholder="Nombre o documento" className="input" aria-label="Buscar en la galería" />
            {zona && <input type="hidden" name="zona" value={zona} />}
            <button className="btn-circle" aria-label="Buscar">
              <Search size={16} />
            </button>
          </form>
          {(zonas.size > 1 || zona) && (
            <nav aria-label="Zonas" className="flex flex-wrap gap-2">
              {[["", { nombre: "Todas", n: buscados.length }] as const, ...[...zonas].sort((a, b) => b[1].n - a[1].n)].map(([clave, z]) => (
                <Link key={clave} href={enlace(clave)} aria-current={clave === zona ? "true" : undefined} className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${clave === zona ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-brand"}`}>
                  {z.nombre} ({z.n})
                </Link>
              ))}
            </nav>
          )}
          {casos.length === 0 ? (
            <div className="card space-y-4 p-8 text-center">
              <p>Ningún antes y después coincide con la búsqueda.</p>
              <Link href="/galeria" className="btn-ghost">
                Ver todos
              </Link>
            </div>
          ) : (
            <Galeria
              casos={casos.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map((x) => ({
                pacienteId: x.antes.pacienteId,
                paciente: x.antes.paciente,
                zona: x.zona,
                tiempo: x.tiempo === "El mismo día" ? "el mismo día" : `${x.tiempo} después`,
                antesId: x.antes.id,
                despuesId: x.despues.id,
                fechas: `Antes: ${fmtFecha(x.antes.fecha)}. Después: ${fmtFecha(x.despues.fecha)}.`,
              }))}
            />
          )}
          <Paginas pagina={pagina} total={casos.length} porPagina={POR_PAGINA} href={(n) => enlace(zona, n)} />
        </>
      )}
    </div>
  );
}
