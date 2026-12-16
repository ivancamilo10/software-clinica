/**
 * Reparte un precio entre paciente y aseguradora.
 * Paciente = valor fijo (cuota moderadora) + porcentaje del precio (copago), nunca más que el precio.
 * Sin dependencias del servidor: lo usan la caja, la pantalla de convenios y la semilla.
 */
export function repartir(precio: number, copagoFijo: number, copagoPorcentaje: number) {
  const paciente = Math.min(precio, Math.round(copagoFijo + (precio * copagoPorcentaje) / 100));
  return { paciente, aseguradora: precio - paciente };
}