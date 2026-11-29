import api from "./client";

// El backend pagina las listas (20 por defecto, máximo 100 por página).
// Esta función pide página por página hasta traer todos los registros.
const PAGE_SIZE = 100;
const MAX_PAGES = 50; // tope de seguridad: 5,000 registros

export async function fetch_all(url, params = {}) {
  const all = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data } = await api.get(url, {
      params: { ...params, limit: PAGE_SIZE, offset: page * PAGE_SIZE },
    });
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return all;
}

// Carga los catálogos que se usan para mostrar nombres en lugar de ids.
// Si alguno falla se usa una lista vacía para no romper la pantalla.
export async function load_lookups() {
  const safe = (request) => request.catch(() => []);

  const [vehicles, drivers, users, locations] = await Promise.all([
    safe(fetch_all("/vehicles/")),
    safe(fetch_all("/drivers/")),
    safe(fetch_all("/users/")),
    // /locations/ no está paginado: devuelve todas
    safe(api.get("/locations/").then((r) => r.data)),
  ]);

  const users_by_id = new Map(users.map((u) => [u.user_id, u]));
  // El backend ya manda el usuario dentro del conductor; si no, se busca en la lista
  const drivers_full = drivers.map((d) => ({ ...d, user: d.user ?? users_by_id.get(d.user_id) ?? null }));

  return {
    vehicle_list: vehicles,
    location_list: locations,
    vehicles: new Map(vehicles.map((v) => [v.vehicle_id, v])),
    drivers: new Map(drivers_full.map((d) => [d.driver_id, d])),
    users: users_by_id,
    user_list: users,
    driver_list: drivers_full,
    locations: new Map(locations.map((l) => [l.location_id, l])),
  };
}

// driver_id del usuario con sesión (solo aplica al rol DRIVER)
export function find_my_driver_id(lookups, username) {
  const me = lookups.user_list.find((u) => u.username === username);
  if (!me) return null;
  return lookups.driver_list.find((d) => d.user_id === me.user_id)?.driver_id ?? null;
}

// Une un viaje con su vehículo, conductor y ubicaciones.
// Los datos resumidos del viaje se completan con los catálogos (que traen más campos).
export function resolve_trip(trip, lookups) {
  if (!trip) return null;
  const vehicle = { ...(trip.vehicle ?? {}), ...(lookups?.vehicles.get(trip.vehicle_id) ?? {}) };
  const driver = { ...(trip.driver ?? {}), ...(lookups?.drivers.get(trip.driver_id) ?? {}) };
  const origin = { ...(trip.origin ?? {}), ...(lookups?.locations.get(trip.origin_id) ?? {}) };
  const destination = {
    ...(trip.destination ?? {}),
    ...(lookups?.locations.get(trip.destination_id) ?? {}),
  };
  const empty = (o) => Object.keys(o).length === 0;
  return {
    ...trip,
    vehicle: empty(vehicle) ? null : vehicle,
    driver: empty(driver) ? null : driver,
    origin: empty(origin) ? null : origin,
    destination: empty(destination) ? null : destination,
  };
}

// Nombre del conductor. Acepta el formato resumido del viaje (first_name directo)
// y el formato de /drivers/ (dentro de user). Nunca falla si viene vacío.
export function driver_name(driver) {
  if (!driver) return "—";
  const first = driver.first_name ?? driver.user?.first_name;
  const last = driver.last_name ?? driver.user?.last_name ?? "";
  if (!first) return "—";
  return `${first} ${last}`.trimEnd();
}

export function vehicle_name(vehicle) {
  if (!vehicle?.brand) return "—";
  return `${vehicle.brand} ${vehicle.model}`;
}
