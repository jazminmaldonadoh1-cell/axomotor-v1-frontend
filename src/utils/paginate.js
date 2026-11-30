// Cantidad de filas que se muestran por página
export const PAGE_SIZE = 10;

// Mantiene la página dentro del rango válido (por ejemplo, tras filtrar)
export function clamp_page(page, total) {
  const total_pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return Math.min(Math.max(page, 1), total_pages);
}

// Devuelve solo las filas de la página indicada
export function paginate(items, page) {
  const safe_page = clamp_page(page, items.length);
  const start = (safe_page - 1) * PAGE_SIZE;
  return items.slice(start, start + PAGE_SIZE);
}