import { PAGE_SIZE, clamp_page } from "../utils/paginate";

// Barra de paginación: no se muestra si todo cabe en una sola página
export default function Pagination({ page, total, on_change }) {
  if (total <= PAGE_SIZE) return null;

  const total_pages = Math.ceil(total / PAGE_SIZE);
  const current = clamp_page(page, total);
  const from = (current - 1) * PAGE_SIZE + 1;
  const to = Math.min(current * PAGE_SIZE, total);

  return (
    <div className="pagination">
      <span className="muted small">
        Mostrando {from}–{to} de {total}
      </span>
      <div className="pagination-buttons">
        <button
          type="button"
          className="btn-outline"
          disabled={current <= 1}
          onClick={() => on_change(current - 1)}
        >
          Anterior
        </button>
        <span className="pagination-page">
          Página {current} de {total_pages}
        </span>
        <button
          type="button"
          className="btn-outline"
          disabled={current >= total_pages}
          onClick={() => on_change(current + 1)}
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}