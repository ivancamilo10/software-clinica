/** Pantallas de carga con la forma de lo que viene: al llegar los datos, nada salta de lugar. */

const B = ({ c }: { c: string }) => <div className={`esqueleto ${c}`} />;
const varios = (n: number) => Array.from({ length: n }, (_, i) => i);

function Pagina({ children, volver = false }: { children: React.ReactNode; volver?: boolean }) {
  return (
    <div className="space-y-6" role="status" aria-busy="true">
      <span className="sr-only">Cargando</span>
      {volver && <B c="h-11 w-40" />}
      <div className="space-y-2.5">
        <B c="h-9 w-64 max-w-full" />
        <B c="h-4 w-96 max-w-full" />
      </div>
      {children}
    </div>
  );
}

const Filas = ({ n = 7 }: { n?: number }) => (
  <div className="card divide-y divide-line px-5">
    {varios(n).map((i) => (
      <div key={i} className="flex items-center gap-4 py-4">
        <B c="size-10 shrink-0 !rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <B c={i % 2 ? "h-4 w-48 max-w-full" : "h-4 w-60 max-w-full"} />
          <B c="h-3 w-32 max-w-full" />
        </div>
        <B c="hidden h-9 w-24 sm:block" />
      </div>
    ))}
  </div>
);

const Cifras = ({ n = 4 }: { n?: number }) => (
  <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
    {varios(n).map((i) => (
      <div key={i} className="card space-y-3 px-4 py-4">
        <B c="h-3 w-24" />
        <B c="h-7 w-28 max-w-full" />
      </div>
    ))}
  </div>
);

const Campos = ({ n = 6 }: { n?: number }) => (
  <div className="card grid gap-5 p-5 sm:grid-cols-2">
    {varios(n).map((i) => (
      <div key={i} className="space-y-2">
        <B c="h-3 w-28" />
        <B c="h-11 w-full" />
      </div>
    ))}
    <B c="h-11 w-40" />
  </div>
);

/** Pacientes, usuarios, historias, chats en espera… */
export const EsqueletoLista = () => (
  <Pagina>
    <B c="h-11 w-full max-w-md" />
    <Filas />
  </Pagina>
);

/** Cifras arriba y tabla abajo: caja, inventario, facturas. */
export const EsqueletoCifras = () => (
  <Pagina>
    <Cifras />
    <Filas n={5} />
  </Pagina>
);

/** Gráficos: indicadores, consumo, supervisión. */
export const EsqueletoGraficos = () => (
  <Pagina>
    <Cifras />
    <div className="grid gap-4 xl:grid-cols-2">
      {varios(2).map((i) => (
        <div key={i} className="card space-y-5 p-5">
          <B c="h-5 w-40" />
          <div className="flex h-56 items-end gap-3">
            {["h-2/5", "h-3/5", "h-1/2", "h-4/5", "h-3/4", "h-full", "h-2/3"].map((h) => (
              <B key={h} c={`flex-1 ${h}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  </Pagina>
);

export const EsqueletoFormulario = () => (
  <Pagina>
    <div className="max-w-4xl">
      <Campos n={8} />
    </div>
  </Pagina>
);

/** Bloques de dos columnas: tareas, ayuda, configuración. */
export const EsqueletoBloques = () => (
  <Pagina>
    <div className="grid gap-8 xl:grid-cols-2">
      {varios(4).map((i) => (
        <div key={i} className="space-y-3">
          <B c="h-5 w-52" />
          <Filas n={2} />
        </div>
      ))}
    </div>
  </Pagina>
);

export const EsqueletoAgenda = () => (
  <Pagina>
    <div className="flex flex-wrap gap-2">
      <B c="h-11 w-32" />
      <B c="h-11 w-48" />
      <B c="h-11 w-40" />
    </div>
    <div className="card space-y-3 p-5">
      {varios(8).map((i) => (
        <div key={i} className="flex items-center gap-4">
          <B c="h-4 w-12 shrink-0" />
          <B c={`h-12 ${i % 3 === 1 ? "w-1/2" : i % 3 ? "w-2/3" : "w-full"}`} />
        </div>
      ))}
    </div>
  </Pagina>
);

export const EsqueletoMes = () => (
  <Pagina>
    <div className="card grid grid-cols-7 gap-2 p-4">
      {varios(35).map((i) => (
        <B key={i} c="h-14 sm:h-24" />
      ))}
    </div>
  </Pagina>
);

/** Ficha del paciente: identidad, resumen y actividad. */
export const EsqueletoFicha = () => (
  <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px]" role="status" aria-busy="true">
    <span className="sr-only">Cargando</span>
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <B c="size-16 shrink-0 !rounded-full" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <B c="h-8 w-64 max-w-full" />
          <B c="h-4 w-48 max-w-full" />
        </div>
        <B c="h-11 w-40" />
      </div>
      <div className="card space-y-4 p-5">
        <B c="h-5 w-40" />
        <B c="h-4 w-full" />
        <B c="h-4 w-3/4" />
        <div className="grid grid-cols-3 gap-2">
          {varios(3).map((i) => (
            <B key={i} c="h-14" />
          ))}
        </div>
      </div>
      <Filas n={3} />
    </div>
    <div className="space-y-4">
      <B c="h-44" />
      <B c="h-64" />
    </div>
  </div>
);

/** Documento: factura, consentimiento, historia impresa. */
export const EsqueletoDocumento = () => (
  <Pagina volver>
    <div className="card max-w-4xl space-y-4 p-8">
      <B c="h-6 w-1/2" />
      {["w-full", "w-11/12", "w-full", "w-4/5", "w-2/3"].map((w, i) => (
        <B key={i} c={`h-4 ${w}`} />
      ))}
      <B c="h-40 w-full" />
      <B c="h-4 w-1/2" />
    </div>
  </Pagina>
);

export const EsqueletoChat = () => (
  <Pagina volver>
    <div className="card space-y-4 p-5">
      {["w-1/2", "ml-auto w-2/5", "w-3/5", "ml-auto w-1/2", "w-1/3"].map((w, i) => (
        <B key={i} c={`h-14 ${w}`} />
      ))}
      <B c="h-12 w-full" />
    </div>
  </Pagina>
);

export const EsqueletoVitrina = () => (
  <Pagina>
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {varios(6).map((i) => (
        <div key={i} className="space-y-3">
          <B c="aspect-[4/3] w-full" />
          <B c="h-5 w-40" />
        </div>
      ))}
    </div>
  </Pagina>
);

export const EsqueletoFotos = () => (
  <Pagina>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="card h-fit space-y-4 p-5">
        <B c="h-5 w-32" />
        <div className="flex flex-wrap gap-2">
          {varios(9).map((i) => (
            <B key={i} c={i % 2 ? "h-11 w-24" : "h-11 w-32"} />
          ))}
        </div>
      </div>
      <B c="h-96" />
    </div>
  </Pagina>
);

export const EsqueletoMapa = () => (
  <Pagina volver>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="card grid h-[min(56dvh,640px)] min-h-80 lg:h-[min(68dvh,640px)] place-items-center">
        <B c="h-3/4 w-56 !rounded-[45%]" />
      </div>
      <div className="space-y-5">
        <div className="card space-y-4 p-5">
          <B c="h-5 w-28" />
          <B c="h-12" />
          <B c="h-11" />
          <B c="h-11" />
        </div>
        <B c="h-40" />
      </div>
    </div>
  </Pagina>
);

export const EsqueletoMenu = () => (
  <div className="space-y-4 px-3 pt-3" aria-hidden>
    {["w-24", "w-32", "w-28", "w-20", "w-36", "w-28", "w-24", "w-32", "w-28"].map((w, i) => (
      <div key={i} className="flex items-center gap-3">
        <B c="size-5 !rounded-md" />
        <B c={`h-3.5 ${w}`} />
      </div>
    ))}
  </div>
);

const Persona = () => (
  <>
    <div className="flex items-center gap-4">
      <B c="size-16 shrink-0 !rounded-full" />
      <div className="space-y-2.5">
        <B c="h-8 w-64 max-w-full" />
        <B c="h-4 w-44" />
      </div>
    </div>
    <div className="flex gap-5 overflow-hidden border-b border-line pb-3">
      {["w-20", "w-14", "w-36", "w-40", "w-16", "w-24"].map((w, i) => (
        <B key={i} c={`h-5 shrink-0 ${w}`} />
      ))}
    </div>
  </>
);

/** Secciones de la ficha: el encabezado y las pestañas no se mueven al cambiar entre ellas. */
export const EsqueletoSeccion = () => (
  <div className="space-y-6" role="status" aria-busy="true">
    <span className="sr-only">Cargando</span>
    <Persona />
    <Filas n={5} />
  </div>
);

export const EsqueletoCuenta = () => (
  <div className="space-y-6" role="status" aria-busy="true">
    <span className="sr-only">Cargando</span>
    <Persona />
    <div className="card grid gap-6 p-5 sm:grid-cols-3">
      {varios(3).map((i) => (
        <div key={i} className="space-y-3">
          <B c="h-3.5 w-24" />
          <B c="h-8 w-36" />
        </div>
      ))}
    </div>
    <Filas n={4} />
  </div>
);
