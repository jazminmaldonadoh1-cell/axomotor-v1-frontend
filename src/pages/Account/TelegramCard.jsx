import { useEffect, useState } from "react";
import api from "../../api/client";
import Icon from "../../components/Icon";

// Solo se abren enlaces https que vengan del servidor
function is_safe_url(url) {
  return typeof url === "string" && /^https:\/\//i.test(url);
}

function format_expiration(value) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
}

// Tarjeta de Cuenta para vincular Telegram (solo se muestra a conductores)
export default function TelegramCard() {
  const [is_linked, set_is_linked] = useState(null); // null = cargando
  const [link, set_link] = useState(null);
  const [is_working, set_is_working] = useState(false);
  const [error, set_error] = useState("");
  const [is_copied, set_is_copied] = useState(false);

  async function load_status() {
    try {
      const { data: me } = await api.get("/drivers/me");
      set_is_linked(Boolean(me.has_linked_telegram_account));
      set_error("");
    } catch {
      set_is_linked(false);
      set_error("No se pudo comprobar si tu cuenta ya está vinculada.");
    }
  }

  useEffect(() => {
    load_status();
  }, []);

  async function handle_create_link() {
    set_error("");
    set_is_copied(false);
    set_is_working(true);
    try {
      if (is_linked) {
        await api.delete("/drivers/reset_link");
        set_is_linked(false);
      }

      const { data } = await api.post("/drivers/create_link");
      set_link(data);
    } catch (err) {
      if (!err.response) set_error("No se pudo conectar con el servidor.");
      else if (is_linked)
        set_error("El servidor aún no permite restablecer la vinculación.");
      else set_error("No se pudo generar el enlace. Intenta de nuevo.");
    } finally {
      set_is_working(false);
    }
  }

  async function handle_copy() {
    try {
      await navigator.clipboard.writeText(link.url);
      set_is_copied(true);
    } catch {
      set_is_copied(false);
    }
  }

  if (is_linked === null) {
    return (
      <section className="form-card">
        <p className="muted">Cargando...</p>
      </section>
    );
  }

  return (
    <section className="form-card">
      <div className="form-card-head">
        <span className="form-card-icon">
          <Icon name="comment" size={20} />
        </span>
        <div>
          <h2>Telegram</h2>
          <p>Recibe avisos y registra incidencias desde el bot de AxoMotor.</p>
        </div>
      </div>

      <div className={is_linked ? "tg-status tg-linked" : "tg-status"}>
        {is_linked ? "Cuenta vinculada" : "Sin vincular"}
      </div>

      {error && <div className="error">{error}</div>}

      {link && is_safe_url(link.url) && (
        <div className="tg-link-box">
          <span className="muted small">
            Abre el enlace y pulsa «Iniciar» en Telegram.
            {link.expires_on && ` Vence a las ${format_expiration(link.expires_on)}`}
                      </span>
          <div className="tg-link-actions">
            <a className="btn-primary" href={link.url} target="_blank" rel="noopener noreferrer">
              Abrir Telegram
            </a>
            <button type="button" className="btn-outline" onClick={handle_copy}>
              {is_copied ? "Enlace copiado" : "Copiar enlace"}
            </button>
          </div>
        </div>
      )}

      <div className="form-card-actions">
        <button
          type="button"
          className={is_linked ? "btn-outline" : "btn-primary"}
          onClick={handle_create_link}
          disabled={is_working}
        >
          {is_working
            ? "Generando..."
            : is_linked
            ? "Restablecer vinculación"
            : link
            ? "Generar otro enlace"
            : "Vincular Telegram"}
        </button>
        {link && (
          <button type="button" className="btn-outline" onClick={load_status} style={{ marginLeft: 10 }}>
            Ya vinculé mi cuenta
          </button>
        )}
      </div>
    </section>
  );
}
