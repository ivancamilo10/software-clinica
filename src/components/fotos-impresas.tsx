import { fmtFecha } from "@/lib/fechas";

type Foto = { id: number; fecha: Date } | null;

/** Antes y después lado a lado, para documentos: se ven igual en pantalla y en papel. */
export function FotosImpresas({ zona, antes, despues, className = "" }: { zona: string; antes: Foto; despues: Foto; className?: string }) {
  return (
    <figure className={`break-inside-avoid ${className}`}>
      <figcaption className="mb-2 font-semibold">{zona}</figcaption>
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ["Antes", antes, "Sin foto de antes"],
            ["Después", despues, "Pendiente: se toma en el control"],
          ] as const
        ).map(([rotulo, f, vacio]) => (
          <div key={rotulo}>
            {f ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto protegida por sesión
              <img src={`/api/fotos/${f.id}`} alt={`${zona}, ${rotulo.toLowerCase()}`} className="aspect-[4/3] w-full rounded-lg bg-well object-contain" />
            ) : (
              <div className="grid aspect-[4/3] w-full place-items-center rounded-lg border border-dashed border-line px-4 text-center text-sm text-muted">{vacio}</div>
            )}
            <p className="mt-1.5 text-[13px]">
              <b className="font-semibold">{rotulo}</b>
              {f && <span className="text-muted">, {fmtFecha(f.fecha)}</span>}
            </p>
          </div>
        ))}
      </div>
    </figure>
  );
}
