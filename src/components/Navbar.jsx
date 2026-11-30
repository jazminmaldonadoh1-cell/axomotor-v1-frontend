import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import Icon from "./Icon";
import NotificationBell from "./NotificationBell";

// on_menu_click abre la barra lateral en pantallas angostas
export default function Navbar({ on_menu_click }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [is_open, set_is_open] = useState(false);

  // Fecha actual en español
  const today = new Date().toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  function handle_logout() {
    logout();
    navigate("/login");
  }

  return (
    <header className="app-topbar">
      <div className="topbar-left">
        <button className="menu-button" onClick={on_menu_click} aria-label="Abrir menú">
          <Icon name="menu" size={22} />
        </button>
        <span className="topbar-date">{today}</span>
      </div>

      <div className="topbar-right">
        <NotificationBell />
        <div className="topbar-menu">
          <button
            className="topbar-avatar"
            onClick={() => set_is_open(!is_open)}
            title={user.username}
          >
            {user.username.charAt(0).toUpperCase()}
          </button>
          {is_open && (
            <div className="topbar-dropdown">
              <div className="topbar-dropdown-name">{user.username}</div>
              <button
                onClick={() => {
                  set_is_open(false);
                  navigate("/account");
                }}
              >
                Mi cuenta
              </button>
              <button onClick={handle_logout}>Cerrar sesión</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}