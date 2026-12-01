import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";

// Características que se muestran en el panel izquierdo
const FEATURES = [
  {
    icon: "pin",
    title: "Ubicación en vivo",
    text: "Seguimiento de cada vehículo en el mapa.",
  },
  {
    icon: "bell",
    title: "Alertas al instante",
    text: "Avisos inmediatos ante eventos importantes.",
  },
  {
    icon: "clipboard",
    title: "Evidencias y reportes",
    text: "Consulta y exporta el historial de cada viaje.",
  },
];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(username, password);
      navigate("/");
    } catch (err) {
      if (!err.response) setError("No se pudo conectar con el servidor.");
      else if (err.response.status === 401)
        setError("Usuario o contraseña incorrectos.");
      else setError("No se pudo iniciar sesión. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <aside className="auth-side">
        <div className="auth-brand">
          <span className="auth-logo">A</span>
          <span className="auth-brand-name">AxoMotor</span>
        </div>

        <h2 className="auth-side-title">
          Monitoreo vehicular
          <br />
          en tiempo real
        </h2>
        <p className="auth-side-text">
          Conoce el estado y el comportamiento de tu flota desde un solo panel.
        </p>

        <ul className="auth-features">
          {FEATURES.map((f) => (
            <li key={f.title} className="auth-feature">
              <span className="auth-feature-icon">
                <Icon name={f.icon} size={16} />
              </span>
              <div>
                <div className="auth-feature-title">{f.title}</div>
                <div className="auth-feature-text">{f.text}</div>
              </div>
            </li>
          ))}
        </ul>

        <span className="auth-side-circle" aria-hidden="true" />
      </aside>

      <main className="auth-main">
        <span className="auth-shape auth-shape-circle" aria-hidden="true" />
        <span className="auth-shape auth-shape-blob" aria-hidden="true" />
        <span className="auth-shape auth-shape-ring" aria-hidden="true" />
        <span className="auth-shape auth-shape-square" aria-hidden="true" />

        <form className="auth-card" onSubmit={handleSubmit}>
          {/* Solo se ve en pantallas angostas, donde el panel izquierdo se oculta */}
          <div className="auth-mobile-brand">
            <span className="auth-logo">A</span>
            <span className="auth-brand-name">AxoMotor</span>
          </div>

          <h1>Hola, bienvenido</h1>
          <p className="auth-subtitle">Inicia sesión en AxoMotor para continuar</p>

          <div className="auth-field">
            <label htmlFor="login-username">Correo electrónico, usuario o teléfono</label>
            <div className="auth-input">
              <Icon name="account" size={18} />
              <input
                id="login-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Escribe tu usuario"
                autoComplete="username"
                autoFocus
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="login-password">Contraseña</label>
            <div className="auth-input">
              <Icon name="lock" size={18} />
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tu contraseña"
                autoComplete="current-password"
                required
              />
            </div>
          </div>

          {error && <div className="error">{error}</div>}

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? "Entrando..." : "Entrar"}
          </button>

          <p className="auth-switch">
            ¿Eres conductor y no tienes cuenta?
            <br />
            <Link to="/register">Crear cuenta de conductor</Link>
          </p>
        </form>
      </main>
    </div>
  );
}