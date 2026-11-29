import { CATEGORIES, STATUSES, createReport, filterReports, nextStatus, summarizeReports, validateReport } from "./core.mjs";

const STORAGE_KEY = "pulsomx-reports-v1";
const THEME_KEY = "pulsomx-theme";
// Estos registros son demostrativos y se identifican así en cada tarjeta.
const DEMO_REPORTS = [
  { id: "demo-1", title: "Luminaria apagada junto al parque", category: "Alumbrado", zone: "Centro", description: "La luminaria de la esquina lleva varias noches apagada. La referencia es el acceso principal del parque.", status: "En seguimiento", createdAt: "2026-11-16T18:20:00.000Z", demo: true },
  { id: "demo-2", title: "Bache en avenida principal", category: "Baches", zone: "Las Torres", description: "Hay un bache visible en el carril derecho, cerca de la parada de transporte. Se solicita revisión preventiva.", status: "Pendiente", createdAt: "2026-11-17T14:05:00.000Z", demo: true },
  { id: "demo-3", title: "Acumulación de basura retirada", category: "Limpieza", zone: "San Miguel", description: "El punto de acumulación cercano al mercado ya fue atendido. El registro permanece como ejemplo de seguimiento.", status: "Resuelto", createdAt: "2026-11-15T09:10:00.000Z", demo: true }
];

const $ = (selector) => document.querySelector(selector);
const elements = {
  list: $("#reports-list"), empty: $("#empty-state"), count: $("#results-count"), search: $("#search-input"),
  categoryFilter: $("#category-filter"), statusFilter: $("#status-filter"), form: $("#report-form"),
  description: $("#description"), descriptionCount: $("#description-count"), formStatus: $("#form-status")
};
let reports = loadReports();

function loadReports() {
  // Si el almacenamiento está dañado, la aplicación vuelve a un estado seguro.
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(parsed)) return [...DEMO_REPORTS];
    return parsed.filter((item) => item && typeof item.id === "string" && CATEGORIES.includes(item.category) && STATUSES.includes(item.status));
  } catch { return [...DEMO_REPORTS]; }
}

function saveReports() { localStorage.setItem(STORAGE_KEY, JSON.stringify(reports)); }
function makeElement(tag, text, className) {
  // textContent evita interpretar como HTML el texto capturado por el usuario.
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function render() {
  // Un solo render actualiza lista, contador y resumen para conservar consistencia.
  const filtered = filterReports(reports, { query: elements.search.value, category: elements.categoryFilter.value, status: elements.statusFilter.value });
  elements.list.replaceChildren();
  filtered.forEach((report) => elements.list.append(buildCard(report)));
  elements.empty.hidden = filtered.length !== 0;
  elements.count.textContent = `${filtered.length} ${filtered.length === 1 ? "reporte encontrado" : "reportes encontrados"}`;
  const summary = summarizeReports(reports);
  $("#stat-total").textContent = summary.total;
  $("#stat-open").textContent = summary.open;
  $("#stat-progress").textContent = summary.progress;
  $("#stat-resolved").textContent = summary.resolved;
}

function buildCard(report) {
  const card = makeElement("article", "", "report-card");
  const header = makeElement("div", "", "report-card-header");
  const title = makeElement("h3", report.title);
  const statusClass = `status status-${report.status.toLowerCase().replaceAll(" ", "-")}`;
  header.append(title, makeElement("span", report.status, statusClass));
  const meta = makeElement("div", "", "report-meta");
  meta.append(makeElement("span", report.category), makeElement("span", report.zone), makeElement("span", formatDate(report.createdAt)));
  if (report.demo) meta.append(makeElement("span", "Ejemplo ficticio"));
  const description = makeElement("p", report.description, "report-description");
  const actions = makeElement("div", "", "report-actions");
  actions.append(makeElement("span", `Folio ${report.id.slice(0, 8)}`));
  if (report.status !== "Resuelto") {
    const advance = makeElement("button", report.status === "Pendiente" ? "Iniciar seguimiento" : "Marcar resuelto", "small-button");
    advance.type = "button";
    advance.addEventListener("click", () => { report.status = nextStatus(report.status); saveReports(); render(); });
    actions.append(advance);
  }
  card.append(header, meta, description, actions);
  return card;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Fecha no disponible" : new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(date);
}

function showErrors(errors) {
  document.querySelectorAll(".field-error").forEach((node) => { node.textContent = errors[node.dataset.errorFor] ?? ""; });
}

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(elements.form));
  values.privacy = $("#privacy-check").checked;
  const validation = validateReport(values);
  showErrors(validation.errors);
  if (!validation.valid) { elements.formStatus.textContent = "Revisa los campos marcados."; return; }
  reports.unshift(createReport(values));
  saveReports();
  elements.form.reset(); elements.descriptionCount.textContent = "0";
  elements.formStatus.textContent = "Reporte guardado en este navegador.";
  render();
  $("#reportes").scrollIntoView({ behavior: "smooth" });
});

[elements.search, elements.categoryFilter, elements.statusFilter].forEach((control) => control.addEventListener("input", render));
elements.description.addEventListener("input", () => { elements.descriptionCount.textContent = String(elements.description.value.length); });

$("#export-button").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(reports, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = `pulsomx-reportes-${new Date().toISOString().slice(0, 10)}.json`; link.click();
  URL.revokeObjectURL(url);
});

$("#reset-button").addEventListener("click", () => {
  // La confirmación previene el borrado accidental de los datos locales.
  if (!window.confirm("¿Quieres borrar los cambios locales y volver a los tres ejemplos?")) return;
  reports = [...DEMO_REPORTS]; saveReports(); render();
});

$("#theme-toggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem(THEME_KEY, document.body.classList.contains("dark") ? "dark" : "light");
});
if (localStorage.getItem(THEME_KEY) === "dark") document.body.classList.add("dark");
render();
