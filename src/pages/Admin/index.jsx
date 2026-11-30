import { useCallback, useEffect, useState } from "react";
import { fetch_all } from "../../api/lookups";
import { useAuth } from "../../auth/AuthContext";
import { get_error_text } from "./helpers";
import UsersTab from "./UsersTab";
import DriversTab from "./DriversTab";
import LocationsTab from "./LocationsTab";

export default function Admin() {
  const { user: me } = useAuth();
  const [tab, set_tab] = useState("users");
  const [users, set_users] = useState([]);
  const [drivers, set_drivers] = useState([]);
  const [is_loading, set_is_loading] = useState(true);
  const [error, set_error] = useState("");

  // Carga todos los usuarios y conductores (fetch_all pide página por página al backend)
  const load_data = useCallback(async () => {
    try {
      const [users_list, drivers_list] = await Promise.all([
        fetch_all("/users/"),
        fetch_all("/drivers/"),
      ]);
      set_users(users_list);
      set_drivers(drivers_list);
      set_error("");
    } catch (err) {
      set_error(get_error_text(err, "No se pudo cargar la información."));
    } finally {
      set_is_loading(false);
    }
  }, []);

  useEffect(() => {
    load_data();
  }, [load_data]);

  if (is_loading) return <p>Cargando...</p>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div>
      <h1>Panel de administración</h1>
      <p className="muted">Crea, edita y deshabilita usuarios y conductores.</p>

      <div className="tabs">
        <button
          className={tab === "users" ? "tab active" : "tab"}
          onClick={() => set_tab("users")}
        >
          Usuarios
        </button>
        <button
          className={tab === "drivers" ? "tab active" : "tab"}
          onClick={() => set_tab("drivers")}
        >
          Conductores
        </button>
        <button className="tab" disabled title="Pendiente: falta el endpoint en el backend">
          Vehículos
        </button>
        <button
          className={tab === "locations" ? "tab active" : "tab"}
          onClick={() => set_tab("locations")}
        >
          Ubicaciones conocidas
        </button>
      </div>

      {tab === "users" && (
        <UsersTab
          users={users}
          drivers={drivers}
          current_username={me.username}
          on_changed={load_data}
        />
      )}
      {tab === "drivers" && <DriversTab drivers={drivers} on_changed={load_data} />}
      {tab === "locations" && <LocationsTab />}
    </div>
  );
}