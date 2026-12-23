/** Escala de Fitzpatrick: seis tonos y cómo responde cada uno al sol. Orienta energía de láser y fotoprotección. */
export const FOTOTIPOS = [
  { n: 1, romano: "I", tono: "#f6dfd0", sol: "Siempre se quema, nunca se broncea" },
  { n: 2, romano: "II", tono: "#eec8ab", sol: "Se quema fácil, se broncea poco" },
  { n: 3, romano: "III", tono: "#dba87f", sol: "A veces se quema, se broncea gradual" },
  { n: 4, romano: "IV", tono: "#b98055", sol: "Rara vez se quema, se broncea bien" },
  { n: 5, romano: "V", tono: "#865537", sol: "Muy rara vez se quema" },
  { n: 6, romano: "VI", tono: "#4b2e20", sol: "Nunca se quema" },
] as const;

export function SelectorFototipo({ valor }: { valor: number | null }) {
  return (
    <fieldset>
      <legend className="label mb-2">Fototipo de piel (escala de Fitzpatrick)</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {FOTOTIPOS.map((f) => (
          <label key={f.n} className="cursor-pointer rounded-lg p-1.5 text-center outline-offset-1 transition-colors has-[:checked]:bg-brand-50 has-[:checked]:outline-2 has-[:checked]:outline-brand has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
            <input type="radio" name="fototipo" value={f.n} defaultChecked={valor === f.n} className="sr-only" />
            <span className="block h-9 rounded-md" style={{ background: f.tono }} />
            <span className="mt-1 block text-sm font-semibold">{f.romano}</span>
            <span className="block text-xs leading-tight text-muted">{f.sol}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** En la ficha: la escala completa con el tono del paciente señalado. */
export function Fototipo({ valor }: { valor: number }) {
  const f = FOTOTIPOS[valor - 1];
  if (!f) return null;
  return (
    <div className="flex items-center gap-3" title={f.sol}>
      <span className="flex overflow-hidden rounded-md" aria-hidden>
        {FOTOTIPOS.map((x) => (
          <span key={x.n} className={x.n === valor ? "h-7 w-9" : "h-7 w-3 opacity-45"} style={{ background: x.tono }} />
        ))}
      </span>
      <span className="text-sm">
        <b className="font-semibold">Fototipo {f.romano}.</b> <span className="text-muted">{f.sol}.</span>
      </span>
    </div>
  );
}
