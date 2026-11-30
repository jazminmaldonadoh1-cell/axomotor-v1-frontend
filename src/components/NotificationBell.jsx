import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import { fetch_all } from "../api/lookups";
import { ALERT_TYPE } from "../utils/labels";
import Icon from "./Icon";
import "./notifications.css";

// Cada cuánto se revisan notificaciones nuevas
const REFRESH_MS = 60000;
// Tipos de notificación que llevan a la pantalla de incidencias
const INCIDENT_TYPES = ["VEHICLE_INCIDENT", "TRIP_INCIDENT", "INCIDENT_UPDATE"];

// "hace 5 min", "hace 2 h", "hace 3 días"
function time_ago(value) {
  const minutes = Math.round((Date.now() - new Date(value)) / 60000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `hace ${days} ${days === 1 ? "día" : "días"}`;
  return new Date(value).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
}

// Campana de notificaciones (GET/PUT/DELETE /alerts) en la barra superior
export default function NotificationBell() {
  const navigate = useNavigate();
  const box_ref = useRef(null);
  const [alerts, set_alerts] = useState([]);
  const [is_open, set_is_open] = useState(false);
  const [only_unread, set_only_unread] = useState(false);
  const [confirm_clear, set_confirm_clear] = useState(false);
  const [error, set_error] = useState("");
  const [busy_id, set_busy_id] = useState(null);

  const load_alerts = useCallback(async () => {
    try {
      const data = await fetch_all("/alerts/");
      set_alerts(data);
      set_error("");
    } catch (err) {
      // Si falla en segundo plano no se interrumpe al usuario
      if (err.response?.status !== 401) set_error("No se pudieron cargar las notificaciones.");
    }
  }, []);

  useEffect(() => {
    load_alerts();
    const timer = setInterval(load_alerts, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load_alerts]);

  // Cierra el panel al hacer clic fuera de él
  useEffect(() => {
    if (!is_open) return undefined;
    function handle_click(e) {
      if (box_ref.current && !box_ref.current.contains(e.target)) {
        set_is_open(false);
        set_confirm_clear(false);
      }
    }
    document.addEventListener("mousedown", handle_click);
    return () => document.removeEventListener("mousedown", handle_click);
  }, [is_open]);

  const unread = alerts.filter((a) => !a.is_read);
  const visible = only_unread ? unread : alerts;

  async function set_read(alert, is_read) {
    set_busy_id(alert.alert_id);
    try {
      const { data } = await api.put(`/alerts/${alert.alert_id}`, { is_read });
      set_alerts((prev) => prev.map((a) => (a.alert_id === data.alert_id ? data : a)));
    } catch {
      set_error("No se pudo actualizar la notificación.");
    } finally {
      set_busy_id(null);
    }
  }

  async function remove(alert) {
    set_busy_id(alert.alert_id);
    try {
      await api.delete(`/alerts/${alert.alert_id}`);
      set_alerts((prev) => prev.filter((a) => a.alert_id !== alert.alert_id));
    } catch {
      set_error("No se pudo eliminar la notificación.");
    } finally {
      set_busy_id(null);
    }
  }

  async function mark_all_read() {
    set_busy_id("all");
    try {
      // El backend actualiza de una en una
      await Promise.all(unread.map((a) => api.put(`/alerts/${a.alert_id}`, { is_read: true })));
      set_alerts((prev) => prev.map((a) => ({ ...a, is_read: true })));
    } catch {
      set_error("No se pudieron marcar todas como leídas.");
      load_alerts();
    } finally {
      set_busy_id(null);
    }
  }

  async function remove_all() {
    set_busy_id("all");
    try {
      await api.delete("/alerts/");
      set_alerts([]);
      set_confirm_clear(false);
    } catch {
      set_error("No se pudieron eliminar las notificaciones.");
    } finally {
      set_busy_id(null);
    }
  }

  // Al abrir una notificación se marca como leída y, si es de incidencias, se va a esa pantalla
  function open_alert(alert) {
    if (!alert.is_read) set_read(alert, true);
    if (INCIDENT_TYPES.includes(alert.type)) {
      set_is_open(false);
      navigate("/incidents");
    }
  }

  return (
    <div className="notif" ref={box_ref}>
      <button
        className={is_open ? "notif-bell open" : "notif-bell"}
        onClick={() => set_is_open(!is_open)}
        title="Notificaciones"
        aria-label={`Notificaciones${unread.length ? `, ${unread.length} sin leer` : ""}`}
      >
        <Icon name="bell" size={20} />
        {unread.length > 0 && <span className="notif-count">{unread.length > 99 ? "99+" : unread.length}</span>}
      </button>

      {is_open && (
        <div className="notif-panel">
          <div className="notif-head">
            <div>
              <b>Notificaciones</b>
              <span className="notif-sub">
                {unread.length > 0 ? `${unread.length} sin leer` : "Todo al día"}
              </span>
            </div>
            <button className="notif-icon-btn" onClick={load_alerts} title="Actualizar">
              <Icon name="refresh" size={16} />
            </button>
          </div>

          <div className="notif-toolbar">
            <div className="notif-tabs">
              <button className={!only_unread ? "active" : ""} onClick={() => set_only_unread(false)}>
                Todas ({alerts.length})
              </button>
              <button className={only_unread ? "active" : ""} onClick={() => set_only_unread(true)}>
                Sin leer ({unread.length})
              </button>
            </div>
            {unread.length > 0 && (
              <button className="link-btn small" onClick={mark_all_read} disabled={busy_id === "all"}>
                Marcar todas como leídas
              </button>
            )}
          </div>

          {error && <div className="error notif-error">{error}</div>}

          <div className="notif-list">
            {visible.length === 0 ? (
              <div className="notif-empty">
                <Icon name="bell" size={26} />
                {only_unread ? "No tienes notificaciones sin leer." : "No tienes notificaciones."}
              </div>
            ) : (
              visible.map((a) => {
                const type = ALERT_TYPE[a.type] ?? { label: a.type, icon: "info" };
                return (
                  <div
                    key={a.alert_id}
                    className={a.is_read ? "notif-item" : "notif-item unread"}
                    onClick={() => open_alert(a)}
                  >
                    <span className="notif-type-icon">
                      <Icon name={type.icon} size={16} />
                    </span>
                    <div className="notif-body">
                      <div className="notif-title">{a.title}</div>
                      {a.content && <div className="notif-content">{a.content}</div>}
                      <div className="notif-meta">
                        {type.label} · {time_ago(a.created_at)}
                      </div>
                    </div>
                    <div className="notif-actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        className="notif-icon-btn"
                        title={a.is_read ? "Marcar como no leída" : "Marcar como leída"}
                        disabled={busy_id === a.alert_id}
                        onClick={() => set_read(a, !a.is_read)}
                      >
                        <Icon name={a.is_read ? "mail" : "check"} size={15} />
                      </button>
                      <button
                        className="notif-icon-btn danger"
                        title="Eliminar"
                        disabled={busy_id === a.alert_id}
                        onClick={() => remove(a)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {alerts.length > 0 && (
            <div className="notif-foot">
              {confirm_clear ? (
                <>
                  <span>¿Eliminar todas las notificaciones?</span>
                  <div>
                    <button className="link-btn small" onClick={() => set_confirm_clear(false)}>
                      Cancelar
                    </button>
                    <button className="notif-danger-btn" onClick={remove_all} disabled={busy_id === "all"}>
                      Sí, eliminar
                    </button>
                  </div>
                </>
              ) : (
                <button className="link-btn small danger" onClick={() => set_confirm_clear(true)}>
                  <Icon name="trash" size={14} /> Eliminar todas
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
