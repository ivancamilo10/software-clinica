/** Una urgencia se guarda como sobreturno con esta marca en el motivo: así se distingue en la agenda. */
export const motivoUrgencia = (motivo?: string | null) => (motivo?.trim() ? `Urgencia: ${motivo.trim()}` : "Urgencia").slice(0, 200);
export const rotuloSobreturno = (motivo: string | null) => (/^Urgencia\b/.test(motivo ?? "") ? "Urgencia" : "Sobreturno");
