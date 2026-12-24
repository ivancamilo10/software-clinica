"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Download, LoaderCircle, Upload } from "@/components/iconos";
import { Aviso, Cifra } from "@/components/ui";
import { documentosRegistrados, importarPacientes } from "@/lib/importar-actions";
import { CAMPOS, celda, detectar, filaTitulos, leerCSV, POR_LOTE, revisar, separarFilas, type Campo, type Fila } from "@/lib/importar-pacientes";

type Hoja = { nombre: string; filas: string[][] };
type Resultado = { nuevos: number; completados: number; saldos: number; deudas: number; pendientes: number };
const VER = 50;
const pesos = (n: number) => `$ ${n.toLocaleString("es-CO")}`;
const etiqueta = (k: Campo) => CAMPOS.find((c) => c.k === k)!.l;

async function leer(archivo: File): Promise<Hoja[]> {
  if (/\.xls$/i.test(archivo.name)) throw new Error("Es un Excel antiguo (.xls). Ábrelo y guárdalo como «Libro de Excel (.xlsx)».");
  if (/\.xlsb$/i.test(archivo.name)) throw new Error("Es un Excel binario (.xlsb). Sube el CSV tal como lo descargaste, o guárdalo como «Libro de Excel (.xlsx)».");
  if (/\.(csv|txt)$/i.test(archivo.name)) {
    const b = await archivo.arrayBuffer();
    let t: string;
    try {
      t = new TextDecoder("utf-8", { fatal: true }).decode(b);
    } catch {
      t = new TextDecoder("windows-1252").decode(b); // como lo guarda Excel en Windows: conserva tildes y eñes
    }
    return [{ nombre: archivo.name, filas: leerCSV(t) }];
  }
  const { default: abrir } = await import("read-excel-file/browser");
  const hojas = await abrir(archivo).catch(() => {
    throw new Error("No se pudo abrir. Comprueba que sea un Excel (.xlsx) y que no tenga contraseña.");
  });
  return hojas.map((h) => ({ nombre: h.sheet, filas: separarFilas(h.data.map((f) => f.map(celda)).filter((f) => f.some(Boolean))) })).filter((h) => h.filas.length);
}

export function ImportarPacientes({ hoy }: { hoy: string }) {
  const [hojas, setHojas] = useState<Hoja[]>([]);
  const [hoja, setHoja] = useState(0);
  const [mapa, setMapa] = useState<(Campo | "")[]>([]);
  const [cambios, setCambios] = useState<Record<number, Fila>>({}); // correcciones hechas aquí, por fila
  const [registrados, setRegistrados] = useState<Set<string>>();
  const [error, setError] = useState<string>();
  const [avance, setAvance] = useState<number>();
  const [fin, setFin] = useState<Resultado>();
  const [corrigiendo, setCorrigiendo] = useState<Set<number>>(new Set());

  const filas = hojas[hoja]?.filas;
  const inicio = useMemo(() => (filas ? filaTitulos(filas) : 0), [filas]);
  const titulos = filas?.[inicio] ?? [];

  const revisadas = useMemo(() => {
    const vistos = new Set<string>();
    return (filas ?? []).slice(inicio + 1).map((f, i) => {
      const base: Fila = {};
      mapa.forEach((k, c) => k && (base[k] = f[c] ?? ""));
      const fila = { ...base, ...cambios[i] };
      const r = revisar(fila, hoy);
      if (!r.errores.documento && vistos.has(r.datos.documento)) r.errores.documento = "repetido en el archivo";
      vistos.add(r.datos.documento);
      return { i, fila, ...r };
    });
  }, [filas, inicio, mapa, cambios, hoy]);
  const malas = revisadas.filter((r) => Object.keys(r.errores).length);
  const buenas = revisadas.filter((r) => !Object.keys(r.errores).length);
  // Una fila que se está corrigiendo no desaparece mientras se escribe.
  const aCorregir = revisadas.filter((r) => Object.keys(r.errores).length || corrigiendo.has(r.i));

  const elegirHoja = async (hs: Hoja[], n: number) => {
    const fs = hs[n].filas;
    const i = filaTitulos(fs);
    const m = detectar(fs[i]);
    setHojas(hs);
    setHoja(n);
    setMapa(m);
    setCambios({});
    setCorrigiendo(new Set());
    setFin(undefined);
    setRegistrados(undefined);
    const c = m.indexOf("documento");
    if (c >= 0) await consultar(fs.slice(i + 1).map((f) => revisar({ documento: f[c] }, hoy).datos.documento));
  };
  const consultar = async (docs: string[]) => setRegistrados(new Set(await documentosRegistrados([...new Set(docs.filter(Boolean))])));

  const subir = async (a?: File) => {
    if (!a) return;
    setError(undefined);
    try {
      const hs = await leer(a);
      if (!hs.length) throw new Error("El archivo está vacío.");
      // La hoja que más se parece a una lista de pacientes.
      const puntos = hs.map((h) => detectar(h.filas[filaTitulos(h.filas)]).filter(Boolean).length);
      await elegirHoja(hs, puntos.indexOf(Math.max(...puntos)));
    } catch (e) {
      setHojas([]);
      setError(e instanceof Error ? e.message : "No se pudo leer el archivo.");
    }
  };

  const guardar = async () => {
    const t: Resultado = { nuevos: 0, completados: 0, saldos: 0, deudas: 0, pendientes: malas.length };
    setError(undefined);
    let hechas = 0;
    try {
      for (; hechas < buenas.length; hechas += POR_LOTE) {
        setAvance(Math.round((hechas / buenas.length) * 100));
        const r = await importarPacientes(buenas.slice(hechas, hechas + POR_LOTE).map((x) => x.fila));
        for (const k of ["nuevos", "completados", "saldos", "deudas"] as const) t[k] += r[k];
      }
      setFin(t);
    } catch {
      setError(`Se interrumpió después de ${Math.min(hechas, buenas.length)} filas. Vuelve a pulsar «Importar»: lo que ya se guardó no se duplica.`);
    }
    setAvance(undefined);
  };

  const descargarPendientes = () => {
    const limpio = (s: string) => `"${s.replace(/^[=+@]/, "'$&").replace(/"/g, '""')}"`;
    const csv = [[...titulos, "Qué corregir"], ...malas.map((r) => [...(filas![inicio + 1 + r.i] ?? []), Object.entries(r.errores).map(([k, v]) => `${etiqueta(k as Campo)}: ${v}`).join("; ")])].map((f) => f.map(limpio).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv" }));
    a.download = "pacientes-por-corregir.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (fin)
    return (
      <div className="space-y-6" role="status">
        <h2 className="section-title">Importación terminada</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Cifra k="Pacientes nuevos" v={fin.nuevos} tono="bien" />
          <Cifra k="Ya existían y se completaron" v={fin.completados} />
          <Cifra k="Saldos a favor cargados" v={fin.saldos} />
          <Cifra k="Deudas cargadas" v={fin.deudas} />
        </div>
        {fin.pendientes > 0 && <Aviso tono="aviso">Quedaron {fin.pendientes} filas sin importar por datos que falta corregir. Descárgalas, corrígelas y vuelve a subir ese archivo.</Aviso>}
        <div className="flex flex-wrap gap-2">
          <Link href="/pacientes" className="btn-primary">
            Ver los pacientes
          </Link>
          {fin.pendientes > 0 && (
            <button type="button" className="btn-ghost" onClick={descargarPendientes}>
              <Download size={16} /> Descargar las que faltan
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={() => (setHojas([]), setFin(undefined))}>
            Importar otro archivo
          </button>
        </div>
      </div>
    );

  return (
    <div className="space-y-8">
      <section className="card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <label className="btn-primary cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand">
            <Upload size={16} /> {hojas.length ? "Cambiar archivo" : "Elegir archivo"}
            <input type="file" accept=".xlsx,.csv,.xls,.xlsb,.txt" className="sr-only" disabled={avance !== undefined} onChange={(e) => (void subir(e.target.files?.[0]), (e.target.value = ""))} />
          </label>
          <a href="/plantilla-pacientes.xlsx" download className="btn-ghost">
            <Download size={16} /> Descargar plantilla
          </a>
        </div>
        <p className="max-w-[70ch] text-muted">Sirve el archivo que exporta tu software anterior, en Excel (.xlsx) o CSV. No importa el orden de las columnas. Lo indispensable es el nombre y el documento.</p>
        {error && <Aviso tono="error">{error}</Aviso>}
      </section>

      {filas && (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="section-title">Qué es cada columna</h2>
              {hojas.length > 1 && (
                <label className="flex items-center gap-2 text-sm">
                  Hoja
                  <select className="input w-auto" value={hoja} onChange={(e) => void elegirHoja(hojas, Number(e.target.value))}>
                    {hojas.map((h, i) => (
                      <option key={h.nombre} value={i}>
                        {h.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <ul className="card grid gap-x-8 gap-y-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
              {titulos.map((t, c) => (
                <li key={c}>
                  <label className="flex flex-col gap-1.5">
                    <span className="truncate font-semibold">{t || `Columna ${c + 1}`}</span>
                    <select
                      className={`input ${mapa[c] ? "" : "text-muted"}`}
                      value={mapa[c] ?? ""}
                      onChange={(e) => {
                        const k = e.target.value as Campo | "";
                        const m = titulos.map((_, j) => (j === c ? k : mapa[j] === k ? "" : (mapa[j] ?? "")));
                        setMapa(m);
                        if (k === "documento") void consultar(filas.slice(inicio + 1).map((f) => revisar({ documento: f[c] }, hoy).datos.documento));
                      }}
                    >
                      <option value="">No importar</option>
                      {CAMPOS.map((x) => (
                        <option key={x.k} value={x.k}>
                          {x.l}
                        </option>
                      ))}
                    </select>
                    <span className="truncate text-sm text-muted">Ejemplo: {filas.slice(inicio + 1).find((f) => f[c])?.[c] ?? "vacía"}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>

          {aCorregir.length > 0 && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="section-title">Por corregir ({malas.length})</h2>
                <button type="button" className="btn-accion" onClick={descargarPendientes}>
                  <Download size={13} /> Descargar esta lista
                </button>
              </div>
              <p className="text-muted">Corrige aquí mismo. Las que dejes así no se importan.</p>
              <ul className="card divide-y divide-line px-5">
                {aCorregir.slice(0, VER).map((r) => {
                  const campos = [...new Set([...Object.keys(r.errores), ...Object.keys(cambios[r.i] ?? {})])] as Campo[];
                  return (
                    <li key={r.i} className="flex flex-wrap items-start gap-x-6 gap-y-3 py-4">
                      <p className="basis-48 pt-6">
                        <span className="block font-semibold">{[r.datos.nombres, r.datos.apellidos].filter(Boolean).join(" ") || "Sin nombre"}</span>
                        <span className="text-sm text-muted">Fila {inicio + r.i + 2}</span>
                      </p>
                      {campos.map((k) => (
                        <label key={k} className="flex flex-col gap-1">
                          <span className="label">{etiqueta(k)}</span>
                          <input
                            className="input w-56"
                            value={r.fila[k] ?? (k === "nombres" || k === "apellidos" ? r.datos[k] : "")}
                            aria-invalid={!!r.errores[k]}
                            onChange={(e) => {
                              // Nombre y apellido se fijan juntos: así corregir uno no vuelve a partir el otro.
                              const nombre = k === "nombres" || k === "apellidos" ? { nombres: r.datos.nombres, apellidos: r.datos.apellidos, segundoApellido: "" } : {};
                              setCambios({ ...cambios, [r.i]: { ...cambios[r.i], ...nombre, [k]: e.target.value } });
                              setCorrigiendo(new Set(corrigiendo).add(r.i));
                            }}
                            onBlur={() => k === "documento" && void consultar(revisadas.map((x) => x.datos.documento))}
                          />
                          <span className={`text-sm ${r.errores[k] ? "text-danger" : "text-success"}`}>{r.errores[k] ?? "Corregido"}</span>
                        </label>
                      ))}
                    </li>
                  );
                })}
              </ul>
              {aCorregir.length > VER && <p className="text-sm text-muted">Se muestran las primeras {VER}. Si son muchas, es más rápido corregirlas en Excel.</p>}
            </section>
          )}

          <section className="space-y-3">
            <h2 className="section-title">Listas para importar ({buenas.length})</h2>
            {buenas.length > 0 && (
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="text-muted">
                    <tr>
                      {["Paciente", "Documento", "Celular", "Nacimiento", "Saldo a favor", "Deuda", "Qué pasa"].map((t) => (
                        <th key={t} className="px-4 py-3 font-medium">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {buenas.slice(0, VER).map(({ i, datos: d }) => (
                      <tr key={i}>
                        <td className="px-4 py-3 font-semibold">
                          {d.nombres} {d.apellidos}
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          {d.tipoDocumento} {d.documento}
                        </td>
                        <td className="px-4 py-3 tabular-nums">{d.telefono ?? "Sin dato"}</td>
                        <td className="px-4 py-3 tabular-nums">{d.fechaNacimiento?.split("-").reverse().join("/") ?? "Sin dato"}</td>
                        <td className="px-4 py-3 tabular-nums">{d.saldo ? pesos(d.saldo) : ""}</td>
                        <td className="px-4 py-3 tabular-nums">{d.deuda ? pesos(d.deuda) : ""}</td>
                        <td className="px-4 py-3">{!registrados ? "" : registrados.has(d.documento) ? "Ya existe: se completa" : "Nuevo"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {buenas.length > VER && <p className="text-sm text-muted">Se muestran las primeras {VER}.</p>}
          </section>

          <div className="sticky bottom-[84px] z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-card p-4 shadow-[var(--shadow-float)] sm:bottom-4">
            <p>
              Saldo a favor: <b className="tabular-nums">{pesos(buenas.reduce((a, r) => a + r.datos.saldo, 0))}</b>. Deudas: <b className="tabular-nums">{pesos(buenas.reduce((a, r) => a + r.datos.deuda, 0))}</b>.
            </p>
            <button type="button" className="btn-primary" disabled={!buenas.length || avance !== undefined} onClick={() => void guardar()}>
              {avance !== undefined ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" /> Importando, {avance} %
                </>
              ) : (
                `Importar ${buenas.length} ${buenas.length === 1 ? "paciente" : "pacientes"}`
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
