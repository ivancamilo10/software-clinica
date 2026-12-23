import { fmtFecha, fmtFechaHora } from "@/lib/fechas";
import type { Aplicacion } from "@/lib/aplicaciones";
import { COLORES_PRODUCTO, enVistas, fmtCantidad, tipoDe, totales, VISTA, type Contenido } from "@/lib/mapa-facial";

/** Las tres vistas del rostro con lo aplicado. Sirve en pantalla y en papel, sin 3D. */
export function VistasRostro({ contenido }: { contenido: Contenido }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-4">
      {enVistas(contenido.puntos).map((v) => (
        <figure key={v.k} className="min-w-0">
          <svg viewBox={`0 0 130 ${VISTA.alto * 100}`} className="h-auto w-full" role="img" aria-label={`${v.l}: ${v.puntos.length} puntos`}>
            <image href={v.img} width={130} height={VISTA.alto * 100} />
            {v.puntos.map(({ q, u, v: y }, i) => (
              <g key={i} transform={`translate(${u * 130} ${y * VISTA.alto * 100})`}>
                <circle r={4.6} fill={COLORES_PRODUCTO[q.p]} stroke="#fff" strokeWidth={0.8} />
                <text textAnchor="middle" y={1.8} fontSize={5} fontWeight={700} fill="#fff">
                  {q.c.toLocaleString("es-CO")}
                </text>
              </g>
            ))}
          </svg>
          <figcaption className="mt-1 text-center text-xs text-muted">{v.l}</figcaption>
        </figure>
      ))}
    </div>
  );
}

export function AplicacionVista({ f, children }: { f: Aplicacion; children?: React.ReactNode }) {
  return (
    <article id={`aplicacion-${f.a.id}`} className="card scroll-mt-24 space-y-4 p-5 print:break-inside-avoid">
      <header>
        <h3 className="font-semibold">{fmtFechaHora(f.a.fecha)}</h3>
        <p className="text-sm text-muted">
          {f.a.autorNombre}, registro {f.a.autorRegistro}
        </p>
        {f.anulacion && (
          <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-danger">
            Anulada por {f.anulacion.autor} el {fmtFechaHora(f.anulacion.fecha)}. Motivo: {f.anulacion.motivo}
          </p>
        )}
        {!f.integra && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-danger">Atención: el contenido no coincide con su huella de firma.</p>}
      </header>
      <div className={f.anulacion ? "opacity-50" : undefined}>
        <VistasRostro contenido={f.contenido} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {totales(f.contenido).map((t, i) => (
          <div key={i}>
            <p className="flex items-baseline justify-between gap-3 font-semibold">
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-3 shrink-0 rounded-full" style={{ background: t.color }} aria-hidden /> {t.producto.nombre}
              </span>
              <span className="shrink-0 tabular-nums">{fmtCantidad(t.total, t.producto.tipo)}</span>
            </p>
            <p className="text-xs text-muted">
              {tipoDe(t.producto.tipo).l}. Lote {t.producto.lote}
              {t.producto.venceEn && `, vence ${fmtFecha(new Date(`${t.producto.venceEn}T12:00:00Z`))}`}
            </p>
            <ul className="mt-2 space-y-0.5 text-sm">
              {t.zonas.map((z) => (
                <li key={z.zona} className="flex justify-between gap-3">
                  <span>
                    {z.zona} <span className="text-muted">({z.puntos === 1 ? "1 punto" : `${z.puntos} puntos`})</span>
                  </span>
                  <span className="tabular-nums">{fmtCantidad(z.total, t.producto.tipo)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {f.contenido.nota && <p className="whitespace-pre-line text-sm">{f.contenido.nota}</p>}
      <p className="break-all text-xs text-faint">Huella SHA-256: {f.a.huella}</p>
      {children}
    </article>
  );
}
