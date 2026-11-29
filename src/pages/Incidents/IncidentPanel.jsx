import { useEffect, useState } from "react";
import api from "../../api/client";
import { driver_name, resolve_trip } from "../../api/lookups";
import Badge from "../../components/Badge";
import MapView from "../../components/MapView";
import { INCIDENT_STATUS, PRIORITY, SEVERITY, SEVERITY_COLOR } from "../../utils/labels";
import { format_datetime, point_to_latlng, polygon_to_latlngs } from "../../utils/format";
import { get_error_text } from "../Admin/helpers";

const MAX_COMMENT = 500;

function person_name(person) {
  if (!person) return null;
  return `${person.first_name} ${person.last_name ?? ""}`.trimEnd();
}

export default function IncidentPanel({
  incident,
  trip,
  lookups,
  all_incidents,
  can_manage,
  on_select,
  on_updated,
  on_close,
}) {
  // Detalle completo: viaje, quién la reportó/revisó y evidencias (GET /incidents/{id})
  const [detail, set_detail] = useState(null);
  const [detail_state, set_detail_state] = useState("loading"); // loading | ready | error

  useEffect(() => {
    api
      .get(`/incidents/${incident.incident_id}`)
      .then(({ data }) => {
        set_detail(data);
        set_detail_state("ready");
      })
      .catch(() => set_detail_state("error"));
  }, [incident.incident_id, incident.status, incident.priority, incident.comments]);

  // Si el viaje no estaba en la lista, se usa el que trae el detalle
  const full_trip = trip ?? (detail?.trip ? resolve_trip(detail.trip, lookups) : null);

  const position = point_to_latlng(incident.geojson);
  const related = all_incidents.find((i) => i.incident_id === incident.related_incident_id);
  const followups = all_incidents.filter((i) => i.related_incident_id === incident.incident_id);

  const user_name = (id) => {
    const u = id ? lookups?.users.get(id) : null;
    return u ? person_name(u) : "—";
  };
  const created_by = person_name(detail?.created_by) ?? (incident.created_by_id ? user_name(incident.created_by_id) : null);
  const reviewed_by = person_name(detail?.reviewed_by) ?? (incident.reviewed_by_id ? user_name(incident.reviewed_by_id) : null);

  // Mapa: el punto de la incidencia y, como referencia, el origen y destino del viaje
  const origin_area = polygon_to_latlngs(lookups?.locations.get(full_trip?.origin_id)?.geojson);
  const destination_area = polygon_to_latlngs(lookups?.locations.get(full_trip?.destination_id)?.geojson);
  const polygons = [];
  if (origin_area.length) polygons.push({ id: "o", positions: origin_area, label: `Origen: ${full_trip?.origin?.name}` });
  if (destination_area.length) {
    polygons.push({ id: "d", positions: destination_area, label: `Destino: ${full_trip?.destination?.name}`, active: true });
  }

  return (
    <aside className="side-panel">
      <div className="panel-head">
        <div className="panel-head-text">
          <h2>{incident.info?.description ?? incident.code}</h2>
          <span className="muted small mono">{incident.info?.code}</span>
          <div className="panel-head-badges">
            <Badge catalog={INCIDENT_STATUS} value={incident.status} />
            <Badge catalog={PRIORITY} value={incident.priority} />
            {incident.info?.severity && <Badge catalog={SEVERITY} value={incident.info.severity} />}
          </div>
        </div>
        <button className="panel-close" onClick={on_close} title="Cerrar">
          ✕
        </button>
      </div>

      <h3>Descripción</h3>
      <p style={{ margin: 0, fontSize: 14 }}>{incident.description}</p>

      <h3>Ubicación</h3>
      {position ? (
        <>
          <MapView
            height={220}
            polygons={polygons}
            markers={[
              {
                id: "inc",
                position,
                radius: 10,
                color: SEVERITY_COLOR[incident.info?.severity],
                label: "Lugar de la incidencia",
              },
            ]}
          />
          <div className="map-legend">
            <span>
              {position[0].toFixed(5)}, {position[1].toFixed(5)}
            </span>
            {polygons.length > 0 && <span>Las áreas son el origen y destino del viaje</span>}
          </div>
        </>
      ) : (
        <p className="muted small" style={{ margin: 0 }}>
          Esta incidencia se registró sin ubicación GPS.
        </p>
      )}

      <h3>Viaje</h3>
      <dl className="detail-list wide">
        <dt>Ruta</dt>
        <dd>
          {full_trip ? `${full_trip.origin?.name ?? "—"} → ${full_trip.destination?.name ?? "—"}` : "—"}
        </dd>
        <dt>Vehículo</dt>
        <dd>
          {full_trip?.vehicle?.plate_number
            ? `${full_trip.vehicle.plate_number} · ${full_trip.vehicle.brand} ${full_trip.vehicle.model}`
            : "—"}
        </dd>
        <dt>Conductor</dt>
        <dd>{driver_name(full_trip?.driver)}</dd>
      </dl>

      <h3>Seguimiento</h3>
      <dl className="detail-list wide">
        <dt>Registrada</dt>
        <dd>{format_datetime(incident.registered_at)}</dd>
        <dt>Reportó</dt>
        {/* Sin creador significa que la generó el dispositivo del vehículo */}
        <dd>{created_by ?? "Dispositivo del vehículo"}</dd>
        <dt>Revisada</dt>
        <dd>
          {format_datetime(incident.reviewed_at)}
          {reviewed_by && <div className="cell-sub">por {reviewed_by}</div>}
        </dd>
        <dt>Cerrada</dt>
        <dd>{format_datetime(incident.closed_at)}</dd>
        {related && (
          <>
            <dt>Relacionada con</dt>
            <dd>
              <button className="link-btn" onClick={() => on_select(related.incident_id)}>
                {related.info?.description ?? related.code}
              </button>
            </dd>
          </>
        )}
        {followups.length > 0 && (
          <>
            <dt>Seguimientos</dt>
            <dd>
              {followups.map((f) => (
                <div key={f.incident_id}>
                  <button className="link-btn" onClick={() => on_select(f.incident_id)}>
                    {f.info?.description ?? f.code}
                  </button>
                </div>
              ))}
            </dd>
          </>
        )}
      </dl>

      <h3>Evidencias</h3>
      {detail_state === "loading" ? (
        <p className="muted small">Cargando evidencias...</p>
      ) : detail_state === "error" ? (
        <div className="error">No se pudieron cargar las evidencias.</div>
      ) : (
        <MediaGallery media={detail?.media_files ?? []} />
      )}

      <h3>Comentarios</h3>
      {can_manage ? (
        <ManageForm incident={incident} on_updated={on_updated} />
      ) : incident.comments ? (
        <div className="comment-box">{incident.comments}</div>
      ) : (
        <p className="muted small" style={{ margin: 0 }}>Sin comentarios.</p>
      )}
    </aside>
  );
}

// Fotos y videos de la incidencia. file_url es un enlace temporal (expira en ~15 min).
function MediaGallery({ media }) {
  if (media.length === 0) {
    return <p className="muted small" style={{ margin: 0 }}>Esta incidencia no tiene evidencias.</p>;
  }

  const sorted = [...media].sort((a, b) => new Date(a.uploaded_at) - new Date(b.uploaded_at));
  return (
    <div className="media-grid">
      {sorted.map((m) => (
        <a key={m.file_id} className="media-item" href={m.file_url} target="_blank" rel="noreferrer">
          {m.type === "VIDEO" ? (
            <video src={m.file_url} controls preload="metadata" onClick={(e) => e.preventDefault()} />
          ) : (
            <img src={m.file_url} alt="Evidencia de la incidencia" loading="lazy" />
          )}
          <span>
            {m.type === "VIDEO" ? "Video" : "Foto"} · {format_datetime(m.uploaded_at)}
          </span>
        </a>
      ))}
    </div>
  );
}

// Cambiar estado, prioridad y comentarios (solo administradores y agentes)
function ManageForm({ incident, on_updated }) {
  const [form, set_form] = useState({
    status: incident.status,
    priority: incident.priority,
    comments: incident.comments ?? "",
  });
  const [error, set_error] = useState("");
  const [success, set_success] = useState("");
  const [is_saving, set_is_saving] = useState(false);

  function update(field, value) {
    set_form((prev) => ({ ...prev, [field]: value }));
    set_success("");
  }

  async function handle_submit(e) {
    e.preventDefault();
    set_error("");
    set_success("");

    // Solo se envían los campos que cambiaron
    const changes = {};
    if (form.status !== incident.status) changes.status = form.status;
    if (form.priority !== incident.priority) changes.priority = form.priority;
    const comments = form.comments.trim();
    if (comments !== (incident.comments ?? "")) {
      if (comments.length < 2) {
        set_error("El comentario debe tener al menos 2 caracteres.");
        return;
      }
      changes.comments = comments;
    }
    if (Object.keys(changes).length === 0) {
      set_error("No hay cambios que guardar.");
      return;
    }

    set_is_saving(true);
    try {
      const { data } = await api.put(`/incidents/${incident.incident_id}`, changes);
      on_updated(data);
      set_success("Cambios guardados.");
    } catch (err) {
      set_error(get_error_text(err, "No se pudieron guardar los cambios."));
    } finally {
      set_is_saving(false);
    }
  }

  return (
    <form className="manage-box" onSubmit={handle_submit}>
      <div className="manage-row">
        <label>
          Estado
          <select value={form.status} onChange={(e) => update("status", e.target.value)}>
            {Object.entries(INCIDENT_STATUS).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Prioridad
          <select value={form.priority} onChange={(e) => update("priority", e.target.value)}>
            {Object.entries(PRIORITY).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        <span>
          Comentarios <span className="char-count">({form.comments.length}/{MAX_COMMENT})</span>
        </span>
        <textarea
          value={form.comments}
          maxLength={MAX_COMMENT}
          placeholder="Escribe lo que se revisó o las acciones tomadas..."
          onChange={(e) => update("comments", e.target.value)}
        />
      </label>

      {error && <div className="error">{error}</div>}
      {success && <div className="success">{success}</div>}

      <div className="manage-actions">
        <span className="char-count">Tu usuario quedará registrado como revisor.</span>
        <button type="submit" className="btn-primary" disabled={is_saving}>
          {is_saving ? "Guardando..." : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}
