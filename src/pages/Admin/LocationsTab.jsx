import { useEffect, useMemo, useState } from "react";
import api from "../../api/client";
import Icon from "../../components/Icon";
import Pagination from "../../components/Pagination";
import { paginate } from "../../utils/paginate";

const METERS_PER_DEGREE = 111320;

function round_coord(value) {
  return Math.round(value * 1e6) / 1e6;
}

// Genera un polígono circular: anillo cerrado de [longitud, latitud]
function build_circle(lat, lng, radius_m, points = 16) {
  const lat_delta = radius_m / METERS_PER_DEGREE;
  const lng_delta = radius_m / (METERS_PER_DEGREE * Math.cos((lat * Math.PI) / 180));
  const ring = [];
  for (let i = 0; i < points; i++) {
    const angle = (2 * Math.PI * i) / points;
    ring.push([
      round_coord(lng + lng_delta * Math.cos(angle)),
      round_coord(lat + lat_delta * Math.sin(angle)),
    ]);
  }
  // El backend exige que el primer y el último punto sean iguales
  ring.push([...ring[0]]);
  return ring;
}

// Lee "latitud, longitud" (el formato que se copia de Google Maps)
function parse_coordinates(text) {
  const parts = text.split(",").map((p) => p.trim());
  if (parts.length !== 2 || parts.some((p) => p === "")) return null;
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

// Centro aproximado del polígono, para mostrarlo en la lista
function get_center(geojson) {
  const ring = geojson?.coordinates?.[0];
  if (!ring || ring.length < 2) return null;
  const vertices = ring.slice(0, -1);
  const lng = vertices.reduce((sum, v) => sum + v[0], 0) / vertices.length;
  const lat = vertices.reduce((sum, v) => sum + v[1], 0) / vertices.length;
  return { lat, lng };
}

function get_create_error(err) {
  if (!err.response) return "No se pudo conectar con el servidor.";
  if (err.response.status === 409) return "Ya existe una ubicación con ese nombre.";
  if (err.response.status === 422)
    return "Los datos no son válidos. Revisa el nombre, la dirección y las coordenadas.";
  return "No se pudo registrar la ubicación.";
}

function Field({ label, icon, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-icon">
        <Icon name={icon} size={18} />
        {children}
      </span>
    </label>
  );
}

// Pestaña de ubicaciones conocidas: lista y registro de nuevas ubicaciones
export default function LocationsTab() {
  const [locations, set_locations] = useState([]);
  const [is_loading, set_is_loading] = useState(true);
  const [load_error, set_load_error] = useState("");
  const [search, set_search] = useState("");
  const [page, set_page] = useState(1);

  const [show_form, set_show_form] = useState(false);
  const [name, set_name] = useState("");
  const [type, set_type] = useState("");
  const [address, set_address] = useState("");
  const [coordinates, set_coordinates] = useState("");
  const [radius, set_radius] = useState("100");
  const [form_error, set_form_error] = useState("");
  const [notice, set_notice] = useState("");
  const [is_saving, set_is_saving] = useState(false);

  useEffect(() => {
    async function load_locations() {
      try {
        const { data } = await api.get("/locations/");
        set_locations(data);
      } catch (err) {
        set_load_error(
          err.response ? "No se pudieron cargar las ubicaciones." : "No se pudo conectar con el servidor."
        );
      } finally {
        set_is_loading(false);
      }
    }
    load_locations();
  }, []);

  // Tipos que ya existen, para sugerirlos al escribir
  const known_types = useMemo(
    () => [...new Set(locations.map((l) => l.type).filter(Boolean))],
    [locations]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const sorted = [...locations].sort(
      (a, b) => new Date(b.registered_at) - new Date(a.registered_at)
    );
    if (!term) return sorted;
    return sorted.filter((l) =>
      `${l.name} ${l.type ?? ""} ${l.address}`.toLowerCase().includes(term)
    );
  }, [locations, search]);

  const page_items = paginate(filtered, page);

  function handle_search(value) {
    set_search(value);
    set_page(1);
  }

  function reset_form() {
    set_name("");
    set_type("");
    set_address("");
    set_coordinates("");
    set_radius("100");
    set_form_error("");
  }

  function toggle_form() {
    set_notice("");
    if (show_form) reset_form();
    set_show_form(!show_form);
  }

  async function handle_submit(e) {
    e.preventDefault();
    set_form_error("");

    const center = parse_coordinates(coordinates);
    if (!center) {
      set_form_error("Escribe las coordenadas como latitud, longitud. Ejemplo: 32.5149, -117.0382");
      return;
    }
    const radius_m = Number(radius);
    if (Number.isNaN(radius_m) || radius_m < 10 || radius_m > 5000) {
      set_form_error("El radio debe estar entre 10 y 5000 metros.");
      return;
    }

    set_is_saving(true);
    try {
      const { data } = await api.post("/locations/", {
        name: name.trim(),
        type: type.trim() || null,
        address: address.trim(),
        location_area: build_circle(center.lat, center.lng, radius_m),
      });
      set_locations((prev) => [data, ...prev]);
      set_page(1);
      reset_form();
      set_show_form(false);
      set_notice("Ubicación registrada correctamente.");
    } catch (err) {
      set_form_error(get_create_error(err));
    } finally {
      set_is_saving(false);
    }
  }

  if (is_loading) return <p>Cargando...</p>;
  if (load_error) return <div className="error">{load_error}</div>;

  return (
    <div>
      <div className="toolbar">
        <input
          className="search-input"
          placeholder="Buscar por nombre, tipo o dirección..."
          value={search}
          onChange={(e) => handle_search(e.target.value)}
        />
        <button className="btn-primary" onClick={toggle_form}>
          {show_form ? "Cancelar" : "+ Nueva ubicación"}
        </button>
      </div>

      {notice && <div className="success">{notice}</div>}

      {show_form && (
        <form className="form-card" onSubmit={handle_submit} style={{ marginBottom: 16 }}>
          <div className="form-card-head">
            <span className="form-card-icon">
              <Icon name="pin" size={20} />
            </span>
            <div>
              <h2>Nueva ubicación conocida</h2>
              <p>Indica el punto central y el radio de la zona.</p>
            </div>
          </div>

          <Field label="Nombre" icon="pin">
            <input value={name} onChange={(e) => set_name(e.target.value)} maxLength={60} required />
          </Field>
          <Field label="Tipo (opcional)" icon="clipboard">
            <input
              value={type}
              onChange={(e) => set_type(e.target.value)}
              maxLength={40}
              list="location-types"
              placeholder="Ej. Almacén, Cliente, Base"
            />
          </Field>
          <datalist id="location-types">
            {known_types.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <Field label="Dirección" icon="map">
            <input value={address} onChange={(e) => set_address(e.target.value)} maxLength={240} required />
          </Field>
          <Field label="Coordenadas del centro (latitud, longitud)" icon="pin">
            <input
              value={coordinates}
              onChange={(e) => set_coordinates(e.target.value)}
              placeholder="32.5149, -117.0382"
              required
            />
          </Field>
          <span className="field-hint">
            En Google Maps, haz clic derecho sobre el lugar y pulsa las coordenadas para copiarlas.
          </span>
          <Field label="Radio de la zona (metros)" icon="map">
            <input
              type="number"
              min="10"
              max="5000"
              value={radius}
              onChange={(e) => set_radius(e.target.value)}
              required
            />
          </Field>

          {form_error && <div className="error">{form_error}</div>}
          <div className="form-card-actions">
            <button className="btn-primary" type="submit" disabled={is_saving}>
              {is_saving ? "Guardando..." : "Registrar ubicación"}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <p className="muted">
          {locations.length === 0
            ? "Todavía no hay ubicaciones registradas."
            : "Ninguna ubicación coincide con la búsqueda."}
        </p>
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Tipo</th>
                <th>Dirección</th>
                <th>Centro</th>
                <th>Registrada</th>
              </tr>
            </thead>
            <tbody>
              {page_items.map((l) => {
                const center = get_center(l.geojson);
                return (
                  <tr key={l.location_id} className="no-click">
                    <td>
                      <strong>{l.name}</strong>
                    </td>
                    <td>{l.type ?? "—"}</td>
                    <td style={{ whiteSpace: "normal", minWidth: 200 }}>{l.address}</td>
                    <td>
                      {center ? (
                        <a
                          href={`https://www.google.com/maps?q=${center.lat},${center.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="muted">
                      {new Date(l.registered_at).toLocaleDateString("es-MX", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pagination page={page} total={filtered.length} on_change={set_page} />
        </div>
      )}
    </div>
  );
}