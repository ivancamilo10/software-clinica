/** Barra de uso de un paquete: consumidas (sólido) + agendadas (claro) sobre el total. */
export function PackProgreso({ sesiones, consumidas, agendadas }: { sesiones: number; consumidas: number; agendadas: number }) {
  const pct = (n: number) => `${Math.min(100, (n / sesiones) * 100)}%`;
  const libres = Math.max(0, sesiones - consumidas - agendadas);
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-well" role="img" aria-label={`${consumidas} usadas, ${agendadas} agendadas, ${libres} por agendar de ${sesiones}`}>
        <span className="bg-brand" style={{ width: pct(consumidas) }} />
        <span className="bg-brand/35" style={{ width: pct(agendadas) }} />
      </div>
      <p className="mt-1 text-[11px] text-muted">
        <b className="text-ink">{consumidas}</b> usadas · {agendadas} agendadas · {libres} por agendar · de {sesiones}
      </p>
    </div>
  );
}
