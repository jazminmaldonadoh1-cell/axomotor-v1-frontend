import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/client";
import { fetch_all } from "../../api/lookups";
import MapView from "../../components/MapView";
import { point_to_latlng } from "../../utils/format";
import "../../styles/modules.css";

// Cada cuánto se actualizan las ubicaciones
const REFRESH_MS = 15000;
// Si la última posición es más vieja que esto, se considera sin señal
const STALE_MINUTES = 15;

const COLORS = {
  on_route: "#2e9e57", // en un viaje en ruta
  parked: "#6e0f2b", // con señal pero sin viaje en ruta
  stale: "#a3949a", // sin señal reciente
};

function minutes_since(value) {
  return Math.round((Date.now() - new Date(value)) / 60000);
}

function since_text(value) {
  const m = minutes_since(value);
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

// Mapa del Inicio: última ubicación de cada vehículo y recorrido de los viajes en ruta
export default function LiveMap() {
  const navigate = useNavigate();
  const [vehicles, set_vehicles] = useState([]);
  const [state, set_state] = useState("loading"); // loading | ready | error
  const [updated_at, set_updated_at] = useState(null);

  const load = useCallback(async () => {
    try {
      const [vehicle_list, active_trips] = await Promise.all([
        fetch_all("/vehicles/"),
        fetch_all("/trips/", { status: "ON_ROUTE" }).catch(() => []),
      ]);

      // Posiciones de cada vehículo (vienen de la más reciente a la más antigua)
      const result = await Promise.all(
        vehicle_list.map(async (v) => {
          const trip = active_trips.find((t) => t.vehicle_id === v.vehicle_id) ?? null;
          const { data } = await api
            .get("/tracking/positions", { params: trip ? { trip_id: trip.trip_id } : { vehicle_id: v.vehicle_id } })
            .catch(() => ({ data: [] }));
          const sorted = [...data].sort((a, b) => new Date(b.registered_at) - new Date(a.registered_at));
          return { vehicle: v, trip, last: sorted[0] ?? null, trail: trip ? sorted.slice().reverse() : [] };
        })
      );

      set_vehicles(result);
      set_updated_at(new Date());
      set_state("ready");
    } catch {
      set_state((prev) => (prev === "ready" ? prev : "error"));
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  if (state === "loading") return <div className="live-map-empty">Cargando ubicaciones...</div>;
  if (state === "error") return <div className="live-map-empty">No se pudieron cargar las ubicaciones.</div>;

  const with_position = vehicles.filter((x) => x.last && point_to_latlng(x.last.geojson));
  const status_of = (x) => {
    if (minutes_since(x.last.registered_at) > STALE_MINUTES) return "stale";
    return x.trip ? "on_route" : "parked";
  };

  const markers = with_position.map((x) => {
    const status = status_of(x);
    const route = x.trip ? ` · ${x.trip.origin?.name ?? ""} → ${x.trip.destination?.name ?? ""}` : "";
    return {
      id: x.vehicle.vehicle_id,
      position: point_to_latlng(x.last.geojson),
      color: COLORS[status],
      radius: 9,
      label: `${x.vehicle.plate_number}${route} · ${Math.round(Number(x.last.speed))} km/h · ${since_text(x.last.registered_at)}`,
      on_click: () => navigate("/trips"),
    };
  });
  const paths = with_position
    .filter((x) => x.trail.length > 1)
    .map((x) => ({
      id: `trail-${x.vehicle.vehicle_id}`,
      positions: x.trail.map((p) => point_to_latlng(p.geojson)).filter(Boolean),
      color: COLORS.on_route,
    }));

  const count = (s) => with_position.filter((x) => status_of(x) === s).length;
  const no_signal_ever = vehicles.length - with_position.length;

  if (with_position.length === 0) {
    return (
      <div className="live-map-empty">
        {vehicles.length === 0
          ? "No hay vehículos registrados."
          : "Ningún vehículo ha enviado su ubicación todavía."}
      </div>
    );
  }

  return (
    <>
      <MapView height={330} markers={markers} paths={paths} />
      <div className="map-legend">
        <span><i style={{ background: COLORS.on_route }} />En ruta ({count("on_route")})</span>
        <span><i style={{ background: COLORS.parked }} />Detenido ({count("parked")})</span>
        <span><i style={{ background: COLORS.stale }} />Sin señal reciente ({count("stale")})</span>
        {no_signal_ever > 0 && <span>{no_signal_ever} sin ubicación</span>}
        {updated_at && (
          <span>
            Actualizado {updated_at.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
      </div>
    </>
  );
}
