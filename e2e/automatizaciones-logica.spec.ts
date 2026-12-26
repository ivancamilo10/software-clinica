import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { horaDeEscribir } from "../src/lib/automatizaciones-reglas";

test("no se escribe en domingo, festivo ni fuera de horario", () => {
  const a = (iso: string) => horaDeEscribir(new Date(`${iso}:00-05:00`));
  expect(a("2026-12-28T10:00")).toBe(true);
  expect(a("2026-12-26T14:30")).toBe(true); // sábado
  for (const no of ["2026-12-28T07:30", "2026-12-28T18:00", "2026-12-26T15:00", "2026-12-27T10:00", "2026-12-25T10:00", "2027-01-11T10:00"]) expect(a(no), no).toBe(false);
});

test("cada mensaje automático llega a quien debe, una sola vez y sin nombrar el tratamiento", () => {
  test.setTimeout(90_000);
  const env = { ...process.env, DATABASE_URL: "", PGLITE_DIR: "memory://", INTEGRACIONES_MODO: "sandbox", WHATSAPP_MODO: "", NODE_OPTIONS: "" };
  const salida = execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "e2e/automaticos-caso.ts"], { env, encoding: "utf8" });
  const r = JSON.parse(salida.split("RESULTADO")[1]) as { apagado: number; domingo: number; juntas: number; otra: number; textos: string[] };
  expect(r).toMatchObject({ apagado: 0, domingo: 0, juntas: 5, otra: 0 });
  expect(r.textos.map((t) => t.match(/(Hola|cumpleaños,) (\w+)/)![2]).sort()).toEqual(["Cumple", "Debe", "Falto", "Paquete", "Presupuesto"]);
  expect(r.textos.join(" ")).not.toMatch(/l[áa]ser|500/i);
});
