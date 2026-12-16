/** Grupo de casillas para elegir sedes (envía varios `sedeIds`). */
export function SedesCheckboxes({ sedes, marcadas = [] }: { sedes: { id: number; nombre: string }[]; marcadas?: number[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {sedes.map((s) => (
        <label
          key={s.id}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-well px-3 py-1.5 text-xs font-semibold has-[:checked]:bg-brand-50 has-[:checked]:text-brand"
        >
          <input type="checkbox" name="sedeIds" value={s.id} defaultChecked={marcadas.includes(s.id)} className="accent-[var(--color-brand)]" />
          {s.nombre}
        </label>
      ))}
    </div>
  );
}
