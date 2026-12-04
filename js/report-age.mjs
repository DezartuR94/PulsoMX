// createdAt es una marca ISO con zona explícita, no una fecha ambigua ni un epoch.
export function registrationDate(value) {
  if (typeof value !== 'string') return null;
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!parts) return null;
  const [, y, m, d, h, min, s, zone] = parts;
  const year = Number(y), month = Number(m), day = Number(d);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > days[month - 1] || Number(h) > 23 || Number(min) > 59 || Number(s) > 59) return null;
  if (zone !== 'Z' && (Number(zone.slice(1, 3)) > 23 || Number(zone.slice(4)) > 59)) return null;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? date : null;
}

// Proyectar las partes locales a UTC evita que días de 23/25 horas alteren la cuenta.
function calendarDay(date) {
  const day = new Date(0);
  day.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  day.setUTCHours(0, 0, 0, 0);
  return day.valueOf() / 86400000;
}

export function registrationAge(createdAt, now) {
  const date = registrationDate(createdAt);
  if (!date || !(now instanceof Date) || !Number.isFinite(now.valueOf())) return 'Fecha de registro no disponible';
  if (date > now) return 'Fecha de registro futura';
  const days = calendarDay(now) - calendarDay(date);
  if (days === 0) return 'Registrado hoy';
  return days === 1 ? 'Hace 1 día' : `Hace ${days} días`;
}
