import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { fetch_all, load_lookups, resolve_trip, find_my_driver_id } from "../../api/lookups";
import Badge from "../../components/Badge";
import Icon from "../../components/Icon";
import MapView from "../../components/MapView";
import Notice from "../../components/Notice";
import SeverityLegend from "../../components/SeverityLegend";
import { INCIDENT_STATUS, PRIORITY, SEVERITY, SEVERITY_COLOR } from "../../utils/labels";
import {
  format_datetime,
  format_short_datetime,
  is_missing_endpoint,
  load_error_text,
  point_to_latlng,
} from "../../utils/format";
import IncidentPanel from "./IncidentPanel";

const STATUS_FILTERS = [
  { key: "ALL", label: "Todas" },
  { key: "OPEN", label: "Abiertas" },
  { key: "IN_REVISION", label: "En revisión" },
  { key: "CLOSED", label: "Cerradas" },
  { key: "DISCARDED", label: "Descartadas" },
];

// Orden para mostrar primero lo más urgente
const PRIORITY_ORDER = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export default function IncidentsTab() {
  const { user } = useAuth();
  const is_driver = user.role === "DRIVER";

  const [incidents, set_incidents] = useState([]);
  const [lookups, set_lookups] = useState(null);
  const [trips_by_id, set_trips_by_id] = useState(new Map());
  const [is_loading, set_is_loading] = useState(true);
  const [error, set_error] = useState("");
  const [not_available, set_not_available] = useState(false);
  const [search, set_search] = useState("");
  const [status_filter, set_status_filter] = useState("ALL");
  const [priority_filter, set_priority_filter] = useState("ALL");
  const [severity_filter, set_severity_filter] = useState("ALL");
  const [selected_id, set_selected_id] = useState(null);
  const [show_map, set_show_map] = useState(true);

  useEffect(() => {
    async function load_data() {
      try {
        const lk = await load_lookups();
        set_lookups(lk);

        // Los viajes sirven para mostrar el vehículo y el conductor de cada incidencia
        const trips = await fetch_all("/trips/").catch(() => []);
        const trip_map = new Map(trips.map((t) => [t.trip_id, resolve_trip(t, lk)]));
        set_trips_by_id(trip_map);

        let list = await fetch_all("/incidents/");

        // Un conductor solo ve las incidencias de sus viajes
        if (is_driver) {
          const my_id = find_my_driver_id(lk, user.username);
          list = list.filter((i) => trip_map.get(i.trip_id)?.driver_id === my_id);
        }

        set_incidents(list);
      } catch (err) {
        if (is_missing_endpoint(err)) set_not_available(true);
        else set_error(load_error_text(err, "las incidencias"));
      } finally {
        set_is_loading(false);
      }
    }
    load_data();
  }, [is_driver, user.username]);

  const counts = useMemo(() => {
    const result = { ALL: incidents.length };
    for (const f of STATUS_FILTERS.slice(1)) {
      result[f.key] = incidents.filter((i) => i.status === f.key).length;
    }
    return result;
  }, [incidents]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return incidents
      .filter((i) => status_filter === "ALL" || i.status === status_filter)
      .filter((i) => priority_filter === "ALL" || i.priority === priority_filter)
      .filter((i) => severity_filter === "ALL" || i.info?.severity === severity_filter)
      .filter((i) => {
        if (!term) return true;
        const trip = trips_by_id.get(i.trip_id);
        const text = [i.info?.code, i.info?.description, i.description, trip?.vehicle?.plate_number]
          .join(" ")
          .toLowerCase();
        return text.includes(term);
      })
      .sort(
        (a, b) =>
          (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9) ||
          new Date(b.registered_at) - new Date(a.registered_at)
      );
  }, [incidents, status_filter, priority_filter, severity_filter, search, trips_by_id]);

  // Puntos del mapa: solo las incidencias filtradas que tienen ubicación GPS
  const markers = filtered
    .map((i) => ({
      id: i.incident_id,
      position: point_to_latlng(i.geojson),
      color: SEVERITY_COLOR[i.info?.severity],
      radius: i.incident_id === selected_id ? 12 : 8,
      label: `${i.info?.description ?? i.info?.code} · ${format_datetime(i.registered_at)}`,
      on_click: () => set_selected_id(i.incident_id),
    }))
    .filter((m) => m.position);
  const without_position = filtered.length - markers.length;

  // Reemplaza la incidencia actualizada sin perder los datos que ya tenía
  function handle_updated(updated) {
    set_incidents((prev) =>
      prev.map((i) => (i.incident_id === updated.incident_id ? { ...i, ...updated } : i))
    );
  }

  const selected = incidents.find((i) => i.incident_id === selected_id) ?? null;

  if (is_loading) return <p>Cargando...</p>;
  if (error) return <div className="error">{error}</div>;
  if (not_available) {
    return (
      <Notice icon="incidents">
        El servidor todavía no tiene el módulo de incidencias (<code>GET /api/v1/incidents</code>).
      </Notice>
    );
  }

  return (
    <>
      <div className="filter-bar">
        <input
          className="search-input"
          placeholder="Buscar por código, descripción o placa"
          value={search}
          onChange={(e) => set_search(e.target.value)}
        />
        <select
          className="select-pill"
          value={priority_filter}
          onChange={(e) => set_priority_filter(e.target.value)}
        >
          <option value="ALL">Todas las prioridades</option>
          <option value="HIGH">Prioridad alta</option>
          <option value="MEDIUM">Prioridad media</option>
          <option value="LOW">Prioridad baja</option>
        </select>
        <select
          className="select-pill"
          value={severity_filter}
          onChange={(e) => set_severity_filter(e.target.value)}
        >
          <option value="ALL">Todas las severidades</option>
          {Object.entries(SEVERITY).map(([value, { label }]) => (
            <option key={value} value={value}>
              Severidad: {label}
            </option>
          ))}
        </select>
      </div>
      <div className="chip-row">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.key}
            className={status_filter === f.key ? "chip active" : "chip"}
            onClick={() => set_status_filter(f.key)}
          >
            {f.label}
            <span className="chip-count">{counts[f.key]}</span>
          </button>
        ))}
        <button className="chip" onClick={() => set_show_map(!show_map)} style={{ marginLeft: "auto" }}>
          <Icon name="map" size={14} />
          {show_map ? "Ocultar mapa" : "Mostrar mapa"}
        </button>
      </div>

      {incidents.length === 0 ? (
        <p className="muted">No hay incidencias registradas.</p>
      ) : (
        <>
          {show_map && (
            <section className="card incidents-map">
              {markers.length > 0 ? (
                <>
                  <MapView height={320} markers={markers} />
                  <SeverityLegend>
                    <span>
                      {markers.length} en el mapa
                      {without_position > 0 && ` · ${without_position} sin ubicación GPS`}
                    </span>
                  </SeverityLegend>
                </>
              ) : (
                <p className="muted small" style={{ margin: 0 }}>
                  Ninguna de las incidencias de este filtro tiene ubicación GPS.
                </p>
              )}
            </section>
          )}

          <div className="split-layout">
            <div className="table-wrapper split-main">
              {filtered.length === 0 ? (
                <p className="muted" style={{ padding: 20, margin: 0 }}>
                  Ninguna incidencia coincide con los filtros.
                </p>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Incidencia</th>
                      <th>Vehículo</th>
                      <th>Severidad</th>
                      <th>Prioridad</th>
                      <th>Estado</th>
                      <th>Registrada</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((i) => {
                      const trip = trips_by_id.get(i.trip_id);
                      return (
                        <tr
                          key={i.incident_id}
                          className={i.incident_id === selected_id ? "row-selected" : ""}
                          onClick={() => set_selected_id(i.incident_id)}
                        >
                          <td style={{ whiteSpace: "normal", minWidth: 200 }}>
                            <div className="cell-title">{i.info?.description ?? i.code}</div>
                            <div className="cell-sub">
                              {i.info?.code} · {truncate(i.description, 60)}
                            </div>
                          </td>
                          <td>{trip?.vehicle?.plate_number ?? "—"}</td>
                          <td>
                            <Badge catalog={SEVERITY} value={i.info?.severity} />
                          </td>
                          <td>
                            <Badge catalog={PRIORITY} value={i.priority} />
                          </td>
                          <td>
                            <Badge catalog={INCIDENT_STATUS} value={i.status} />
                          </td>
                          <td className="muted">{format_short_datetime(i.registered_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {selected ? (
              <IncidentPanel
                key={selected.incident_id}
                incident={selected}
                trip={trips_by_id.get(selected.trip_id) ?? null}
                lookups={lookups}
                all_incidents={incidents}
                can_manage={!is_driver}
                on_select={set_selected_id}
                on_updated={handle_updated}
                on_close={() => set_selected_id(null)}
              />
            ) : (
              <aside className="side-panel side-panel-empty">
                <span className="access-icon">
                  <Icon name="incidents" size={24} />
                </span>
                Selecciona una incidencia en la tabla o en el mapa para ver su detalle, evidencias y
                comentarios.
              </aside>
            )}
          </div>
        </>
      )}
    </>
  );
}

function truncate(text, max) {
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
