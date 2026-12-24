"use client";

import { useEffect, useState } from "react";
import { aMinutos, horaHHMM } from "@/lib/fechas";

/** Segundos del día en Bogotá, sea cual sea la zona del equipo. */
const segundos = (ms: number) => aMinutos(horaHHMM(new Date(ms))) * 60 + (Math.floor(ms / 1000) % 60);

/** Las tres agujas. Los ángulos crecen todo el día, así el segundero nunca se devuelve al pasar por las doce. */
export function Manecillas({ ahora }: { ahora: number }) {
  const [s, setS] = useState(() => segundos(ahora));
  useEffect(() => {
    const poner = () => setS(segundos(Date.now()));
    const t = setInterval(poner, 1000);
    return () => clearInterval(t);
  }, []);
  const giro = (g: number) => ({ transform: `rotate(${g}deg)`, transformOrigin: "200px 200px" });
  return (
    <g strokeLinecap="round" className="pointer-events-none">
      <g style={giro(s / 120)} stroke="var(--color-ink)">
        <line x1={200} y1={200} x2={200} y2={180} strokeWidth={3} />
        <line x1={200} y1={178} x2={200} y2={142} strokeWidth={8} />
      </g>
      <g style={giro(s / 10)} stroke="var(--color-ink)">
        <line x1={200} y1={200} x2={200} y2={180} strokeWidth={3} />
        <line x1={200} y1={178} x2={200} y2={104} strokeWidth={6} />
      </g>
      <line x1={200} y1={222} x2={200} y2={94} stroke="#e5484d" strokeWidth={1.6} style={{ ...giro(s * 6), transition: "transform 0.18s var(--ease-suave)" }} />
      <circle cx={200} cy={200} r={6} fill="var(--color-card)" stroke="#e5484d" strokeWidth={2.5} />
    </g>
  );
}
