import { useMemo, useState } from "react";
import api from "../../api/client";
import { driver_name } from "../../api/lookups";
import MapView from "../../components/MapView";
import { VEHICLE_STATUS } from "../../utils/labels";
import { polygon_to_latlngs } from "../../utils/format";
import { get_error_text } from "../Admin/helpers";

// Vehículos que no se pueden asignar a un viaje
const UNAVAILABLE_VEHICLE = ["OUT_OF_SERVICE", "UNDER_MAINTENANCE", "DOCUMENTS_EXPIRED", "HELD_BY_AUTHORITIES"];
// Estados en los que un viaje sigue activo
const ACTIVE_TRIP = ["PLANNED", "DELAYED", "ON_ROUTE", "STOPPED", "GPS_SIGNAL_LOST"];

// "2026-11-29T10:30" en hora local, para los <input type="datetime-local">
function to_local_input(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Próxima media hora a partir de ahora
function next_half_hour() {
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60);
  return d;
}

function license_expired(driver, on_date) {
  if (!driver.license_exp_date) return false;
  return new Date(`${driver.license_exp_date}T23:59:59`) < on_date;
}

// Ventana para programar un viaje nuevo (POST /trips/)
export default function TripFormModal({ lookups, trips, on_close, on_saved }) {
  const [form, set_form] = useState({
    vehicle_id: "",
    driver_id: "",
    origin_id: "",
    destination_id: "",
    departure_date: to_local_input(next_half_hour()),
    arrive_date: "",
    status: "PLANNED",
  });
  const [error, set_error] = useState("");
  const [is_saving, set_is_saving] = useState(false);

  function update(field, value) {
    set_form((prev) => ({ ...prev, [field]: value }));
    set_error("");
  }

  const departure = form.departure_date ? new Date(form.departure_date) : new Date();

  const vehicles = useMemo(
    () => [...lookups.vehicle_list].sort((a, b) => a.plate_number.localeCompare(b.plate_number)),
    [lookups]
  );
  const drivers = useMemo(
    () =>
      lookups.driver_list
        .filter((d) => d.is_enabled)
        .sort((a, b) => driver_name(a).localeCompare(driver_name(b))),
    [lookups]
  );
  const locations = useMemo(
    () => [...lookups.location_list].sort((a, b) => a.name.localeCompare(b.name)),
    [lookups]
  );

  // Avisos: el vehículo o el conductor ya tienen otro viaje activo
  const active_trips = trips.filter((t) => ACTIVE_TRIP.includes(t.status));
  const vehicle_busy = form.vehicle_id && active_trips.some((t) => t.vehicle_id === form.vehicle_id);
  const driver_busy = form.driver_id && active_trips.some((t) => t.driver_id === form.driver_id);

  // Vista previa de la ruta en el mapa
  const origin = lookups.locations.get(form.origin_id);
  const destination = lookups.locations.get(form.destination_id);
  const polygons = [];
  if (origin) polygons.push({ id: "o", positions: polygon_to_latlngs(origin.geojson), label: `Origen: ${origin.name}` });
  if (destination) {
    polygons.push({ id: "d", positions: polygon_to_latlngs(destination.geojson), label: `Destino: ${destination.name}`, active: true });
  }

  async function handle_submit(e) {
    e.preventDefault();
    set_error("");

    if (!form.vehicle_id || !form.driver_id || !form.origin_id || !form.destination_id) {
      set_error("Selecciona vehículo, conductor, origen y destino.");
      return;
    }
    if (form.origin_id === form.destination_id) {
      set_error("El origen y el destino deben ser ubicaciones distintas.");
      return;
    }
    if (!form.departure_date) {
      set_error("Indica la fecha y hora de salida.");
      return;
    }
    const departure_iso = new Date(form.departure_date).toISOString();
    let arrive_iso = null;
    if (form.arrive_date) {
      if (new Date(form.arrive_date) < new Date(form.departure_date)) {
        set_error("La llegada estimada no puede ser antes de la salida.");
        return;
      }
      arrive_iso = new Date(form.arrive_date).toISOString();
    }

    const payload = {
      vehicle_id: form.vehicle_id,
      driver_id: form.driver_id,
      origin_id: form.origin_id,
      destination_id: form.destination_id,
      departure_date: departure_iso,
      status: form.status,
    };
    if (arrive_iso) payload.arrive_date = arrive_iso;

    set_is_saving(true);
    try {
      const { data } = await api.post("/trips/", payload);
      await on_saved(data);
      on_close();
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (err.response?.status === 404 && typeof detail === "string") {
        set_error("Alguno de los datos seleccionados ya no existe. Recarga la página e inténtalo de nuevo.");
      } else {
        set_error(get_error_text(err, "No se pudo crear el viaje."));
      }
    } finally {
      set_is_saving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal modal-wide">
        <div className="modal-header">
          <h2>Nuevo viaje</h2>
          <button className="modal-close" onClick={on_close} type="button">
            ✕
          </button>
        </div>

        <form className="modal-form" onSubmit={handle_submit}>
          <h3>Ruta</h3>
          <div className="form-grid">
            <label>
              Origen
              <select value={form.origin_id} onChange={(e) => update("origin_id", e.target.value)} required>
                <option value="">Selecciona una ubicación</option>
                {locations.map((l) => (
                  <option key={l.location_id} value={l.location_id}>
                    {l.name}
                    {l.type ? ` (${l.type})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Destino
              <select
                value={form.destination_id}
                onChange={(e) => update("destination_id", e.target.value)}
                required
              >
                <option value="">Selecciona una ubicación</option>
                {locations
                  .filter((l) => l.location_id !== form.origin_id)
                  .map((l) => (
                    <option key={l.location_id} value={l.location_id}>
                      {l.name}
                      {l.type ? ` (${l.type})` : ""}
                    </option>
                  ))}
              </select>
            </label>
          </div>

          {locations.length === 0 ? (
            <div className="error">
              No hay ubicaciones conocidas registradas. Primero hay que dar de alta al menos dos.
            </div>
          ) : (
            <>
              <MapView height={200} polygons={polygons} />
              <div className="map-legend">
                {origin && <span>Origen: {origin.address}</span>}
                {destination && <span>Destino: {destination.address}</span>}
                {!origin && !destination && <span>Elige origen y destino para verlos en el mapa.</span>}
              </div>
            </>
          )}

          <h3>Asignación</h3>
          <div className="form-grid">
            <label>
              Vehículo
              <select value={form.vehicle_id} onChange={(e) => update("vehicle_id", e.target.value)} required>
                <option value="">Selecciona un vehículo</option>
                {vehicles.map((v) => {
                  const unavailable = UNAVAILABLE_VEHICLE.includes(v.status);
                  return (
                    <option key={v.vehicle_id} value={v.vehicle_id} disabled={unavailable}>
                      {v.plate_number} · {v.brand} {v.model}
                      {unavailable ? ` — ${VEHICLE_STATUS[v.status]?.label ?? v.status}` : ""}
                    </option>
                  );
                })}
              </select>
              {vehicle_busy && <span className="form-hint warn">Este vehículo ya tiene otro viaje activo.</span>}
            </label>
            <label>
              Conductor
              <select value={form.driver_id} onChange={(e) => update("driver_id", e.target.value)} required>
                <option value="">Selecciona un conductor</option>
                {drivers.map((d) => {
                  const expired = license_expired(d, departure);
                  return (
                    <option key={d.driver_id} value={d.driver_id} disabled={expired}>
                      {driver_name(d)}
                      {expired ? " — licencia vencida" : ""}
                    </option>
                  );
                })}
              </select>
              {driver_busy && <span className="form-hint warn">Este conductor ya tiene otro viaje activo.</span>}
            </label>
          </div>

          <h3>Horario</h3>
          <div className="form-grid">
            <label>
              Salida
              <input
                type="datetime-local"
                value={form.departure_date}
                onChange={(e) => update("departure_date", e.target.value)}
                required
              />
            </label>
            <label>
              <span>
                Llegada estimada <span className="form-hint">(opcional)</span>
              </span>
              <input
                type="datetime-local"
                value={form.arrive_date}
                min={form.departure_date}
                onChange={(e) => update("arrive_date", e.target.value)}
              />
            </label>
            <label className="span-2">
              Estado inicial
              <select value={form.status} onChange={(e) => update("status", e.target.value)}>
                <option value="PLANNED">Programado (sale después)</option>
                <option value="ON_ROUTE">En ruta (ya salió)</option>
              </select>
            </label>
          </div>

          {error && <div className="error">{error}</div>}

          <div className="form-actions">
            <button type="button" className="btn-secondary" onClick={on_close}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={is_saving}>
              {is_saving ? "Guardando..." : "Crear viaje"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
