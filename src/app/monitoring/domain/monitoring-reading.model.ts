/**
 * Monitoring reading.
 *
 * Desde el Sprint 3 la vista también muestra el etileno y el dispositivo que envió la lectura;
 * el backend ya los devolvía en GET /api/monitoring/latest (ethyleneLevel, deviceId).
 */
export interface MonitoringReading {
  id: number;
  temperature: number;
  humidity: number;
  /** Nivel de etileno en ppm (estimado por el MQ135 del dispositivo). */
  ethyleneLevel?: number | null;
  /** Identificador del dispositivo que envió la lectura (p. ej. esp32-freshsense-1). */
  deviceId?: string | null;
  recordedAt: string;
  /** Estado de frescura ya clasificado por el Edge: GREEN | YELLOW | RED | UNKNOWN. */
  status?: string;
  /** Categoría contra la que el Edge clasificó la lectura (etiqueta de referencia). */
  category?: string;
}
