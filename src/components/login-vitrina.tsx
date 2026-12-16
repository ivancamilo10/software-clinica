import { CalendarDays, HeartPulse, Users, Wallet } from "lucide-react";

/** Panel decorativo del login: tarjetas de muestra con el estilo del sistema (datos ficticios). */
export function LoginVitrina() {
  const turnos = [
    { hora: "08:00", nombre: "Camila García", motivo: "Control", estado: "Atendido", tono: "bg-emerald-50 text-emerald-700" },
    { hora: "08:30", nombre: "Andrés Ramírez", motivo: "Palpitaciones", estado: "En sala", tono: "bg-violet-50 text-violet-700" },
    { hora: "09:00", nombre: "Lucía Moreno", motivo: "Primera vez", estado: "Confirmado", tono: "bg-brand-50 text-brand" },
  ];

  return (
    <div aria-hidden className="pointer-events-none relative mx-auto w-full max-w-xl select-none">
      {/* Tarjeta principal: agenda del día */}
      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="section-title">Agenda de hoy</h3>
          <span className="pill bg-well text-xs text-muted">
            <CalendarDays size={13} /> 3 turnos
          </span>
        </div>
        <ul className="space-y-2.5">
          {turnos.map((t) => (
            <li key={t.hora} className="flex items-center gap-3 rounded-xl bg-white/70 p-2.5">
              <span className="w-12 text-sm font-semibold">{t.hora}</span>
              <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-50 to-[#c9dbff] text-xs font-bold text-brand">
                {t.nombre
                  .split(" ")
                  .map((p) => p[0])
                  .join("")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{t.nombre}</span>
                <span className="block text-xs text-muted">{t.motivo}</span>
              </span>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${t.tono}`}>{t.estado}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Fila de indicadores */}
      <div className="mt-4 grid grid-cols-3 gap-4">
        <Indicador icon={<Users size={17} />} valor="128" etiqueta="Pacientes" />
        <Indicador icon={<HeartPulse size={17} />} valor="94%" etiqueta="Asistencia" />
        <Indicador icon={<Wallet size={17} />} valor="$4,2 M" etiqueta="Caja del mes" />
      </div>

      {/* Tarjeta de signos vitales con onda */}
      <div className="card mt-4 flex items-center gap-4 p-5">
        <span className="icon-tile" data-tone="brand">
          <HeartPulse size={18} />
        </span>
        <div className="flex-1">
          <p className="text-xs text-muted">Frecuencia cardiaca</p>
          <p className="text-lg font-bold">
            72 <span className="text-xs font-medium text-muted">lpm</span>
          </p>
        </div>
        <svg viewBox="0 0 160 40" className="h-10 w-40 text-brand">
          <path
            d="M0 22 H40 L48 22 L54 8 L60 34 L66 14 L72 22 H100 L106 22 L112 6 L118 36 L124 18 L130 22 H160"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

function Indicador({ icon, valor, etiqueta }: { icon: React.ReactNode; valor: string; etiqueta: string }) {
  return (
    <div className="card p-4">
      <span className="text-brand">{icon}</span>
      <p className="mt-2 text-xl font-bold tracking-tight">{valor}</p>
      <p className="text-xs text-muted">{etiqueta}</p>
    </div>
  );
}
