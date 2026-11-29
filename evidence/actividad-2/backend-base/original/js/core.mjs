export const CATEGORIES = ["Alumbrado", "Baches", "Limpieza", "Agua", "Otro"];
export const STATUSES = ["Pendiente", "En seguimiento", "Resuelto"];

// La lógica se mantiene separada de la interfaz para poder probarla sin navegador.
export function normalizeText(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function validateReport(input) {
  // Las listas permitidas y los límites reducen entradas inesperadas.
  const errors = {};
  const title = String(input.title ?? "").trim();
  const zone = String(input.zone ?? "").trim();
  const description = String(input.description ?? "").trim();
  if (title.length < 5 || title.length > 70) errors.title = "Escribe entre 5 y 70 caracteres.";
  if (!CATEGORIES.includes(input.category)) errors.category = "Selecciona una categoría válida.";
  if (zone.length < 2 || zone.length > 50) errors.zone = "Escribe una zona general válida.";
  if (description.length < 10 || description.length > 350) errors.description = "Escribe entre 10 y 350 caracteres.";
  if (input.privacy !== true) errors.privacy = "Confirma que el texto no contiene datos personales.";
  return { valid: Object.keys(errors).length === 0, errors };
}

export function createReport(input, now = new Date(), id = globalThis.crypto?.randomUUID?.() ?? `r-${Date.now()}`) {
  const result = validateReport(input);
  if (!result.valid) throw new Error("El reporte contiene datos inválidos.");
  return {
    id,
    title: input.title.trim(),
    category: input.category,
    zone: input.zone.trim(),
    description: input.description.trim(),
    status: "Pendiente",
    createdAt: now.toISOString(),
    demo: false
  };
}

export function filterReports(reports, filters = {}) {
  const query = normalizeText(filters.query);
  return reports.filter((report) => {
    const haystack = normalizeText(`${report.title} ${report.description} ${report.zone}`);
    const matchesQuery = !query || haystack.includes(query);
    const matchesCategory = !filters.category || filters.category === "all" || report.category === filters.category;
    const matchesStatus = !filters.status || filters.status === "all" || report.status === filters.status;
    return matchesQuery && matchesCategory && matchesStatus;
  });
}

export function summarizeReports(reports) {
  return {
    total: reports.length,
    open: reports.filter((item) => item.status === "Pendiente").length,
    progress: reports.filter((item) => item.status === "En seguimiento").length,
    resolved: reports.filter((item) => item.status === "Resuelto").length
  };
}

export function nextStatus(status) {
  const index = STATUSES.indexOf(status);
  if (index < 0) return "Pendiente";
  return STATUSES[Math.min(index + 1, STATUSES.length - 1)];
}
