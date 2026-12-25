import { expect, test } from "@playwright/test";
import { elegirCandidatos, sueleFaltar, type Candidato } from "../src/lib/huecos-reglas";

const h = { id: 1, inicio: new Date("2027-01-12T15:00:00Z"), duracion: 30, profesionalId: 7 };
const c = (pacienteId: number, origen: Candidato["origen"], x: Partial<Candidato> = {}): Candidato => ({ pacienteId, origen, motivo: "", ...x });
const cita = (dia: string) => ({ id: 9, inicio: new Date(`${dia}T15:00:00Z`) });

test("hueco: primero quien lo pidió, después quien puede adelantar, y al final quien dejó de venir", () => {
  const lista = [c(1, "ausente"), c(2, "cita", { cita: cita("2027-01-20"), profesionalId: 7 }), c(3, "espera"), c(4, "retoque"), c(3, "cita", { cita: cita("2027-01-25") })];
  expect(elegirCandidatos(h, lista, () => 0, new Set()).map((x) => [x.pacienteId, x.origen])).toEqual([[3, "espera"], [4, "retoque"], [2, "cita"], [1, "ausente"]]);
});

test("hueco: no propone lo que no cabe, otro profesional, un adelanto mínimo ni a quien dijo que no", () => {
  const lista = [c(1, "espera", { duracion: 60 }), c(2, "cita", { profesionalId: 8, cita: cita("2027-01-30") }), c(3, "cita", { cita: cita("2027-01-13") }), c(4, "cita", { cita: cita("2027-01-11") }), c(5, "ausente"), c(6, "ausente")];
  expect(elegirCandidatos(h, lista, () => 0, new Set([5])).map((x) => x.pacienteId)).toEqual([6]);
});

test("hueco: con el mismo motivo va antes quien no suele faltar", () => {
  const faltas = (id: number) => (id === 1 ? 3 : 0);
  expect(elegirCandidatos(h, [c(1, "ausente"), c(2, "ausente")], faltas, new Set()).map((x) => x.pacienteId)).toEqual([2, 1]);
});

test("suele faltar: dos faltas, o una reciente; una sola vieja entre muchas citas no", () => {
  expect([sueleFaltar(2, 9, false), sueleFaltar(1, 1, true), sueleFaltar(1, 6, true), sueleFaltar(1, 6, false), sueleFaltar(0, 5, false)]).toEqual([true, true, true, false, false]);
});
