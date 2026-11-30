import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import api from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { LICENSE_CLASSES, PHONE_REGEX, USERNAME_REGEX, get_error_text } from "./Admin/helpers";

const EMPTY_FORM = {
  first_name: "",
  last_name: "",
  email: "",
  phone_number: "",
  username: "",
  password: "",
  password_confirm: "",
  license_number: "",
  license_class: "B",
  license_iss_date: "",
  license_exp_date: "",
};

// Fecha de hoy en formato AAAA-MM-DD, para limitar la fecha de expedición
function get_today() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// Registro público: solo permite crear cuentas con rol de conductor
export default function Register() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, set_form] = useState(EMPTY_FORM);
  const [error, set_error] = useState("");
  const [is_saving, set_is_saving] = useState(false);
  // Si el usuario se creó pero falló la licencia, se guarda su id para reintentar
  const [created_user_id, set_created_user_id] = useState(null);

  if (user) return <Navigate to="/" replace />;

  function update(field, value) {
    set_form((prev) => ({ ...prev, [field]: value }));
  }

  function validate() {
    if (!USERNAME_REGEX.test(form.username.trim())) {
      return "El nombre de usuario solo admite letras, números, puntos y guiones bajos.";
    }
    if (!PHONE_REGEX.test(form.phone_number.trim())) {
      return "El teléfono debe tener el formato +52 664-123-4567.";
    }
    if (form.password.length < 8) {
      return "La contraseña debe tener al menos 8 caracteres.";
    }
    if (form.password !== form.password_confirm) {
      return "Las contraseñas no coinciden.";
    }
    if (!/^\d{8,20}$/.test(form.license_number.trim())) {
      return "El número de licencia debe tener de 8 a 20 dígitos, sin espacios ni guiones.";
    }
    if (!form.license_iss_date || !form.license_exp_date) {
      return "Indica las fechas de expedición y vencimiento de la licencia.";
    }
    if (form.license_exp_date <= form.license_iss_date) {
      return "El vencimiento debe ser posterior a la expedición.";
    }
    return "";
  }

  async function handle_submit(e) {
    e.preventDefault();
    set_error("");

    const validation_error = validate();
    if (validation_error) {
      set_error(validation_error);
      return;
    }

    set_is_saving(true);
    const username = form.username.trim().toLowerCase();

    // Paso 1: crear el usuario con rol de conductor (se omite si ya se creó antes)
    let user_id = created_user_id;
    if (!user_id) {
      try {
        const { data } = await api.post("/users/", {
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          email: form.email.trim(),
          username,
          phone_number: form.phone_number.trim(),
          password: form.password,
          role: "DRIVER",
        });
        user_id = data.user_id;
        set_created_user_id(user_id);
      } catch (err) {
        set_error(
          get_error_text(
            err,
            "No se pudo crear la cuenta.",
            "Ya existe una cuenta con ese usuario, correo o teléfono."
          )
        );
        set_is_saving(false);
        return;
      }
    }

    // Paso 2: iniciar sesión con la cuenta nueva (el registro de licencia lo exige)
    try {
      const credentials = new URLSearchParams();
      credentials.append("username", username);
      credentials.append("password", form.password);
      const { data } = await api.post("/auth/token", credentials);
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
    } catch {
      set_error("La cuenta se creó, pero no se pudo iniciar sesión. Intenta entrar desde el inicio de sesión.");
      set_is_saving(false);
      return;
    }

    // Paso 3: registrar la licencia del conductor
    try {
      await api.post("/drivers/", {
        user_id,
        license_number: form.license_number.trim(),
        license_class: form.license_class,
        license_iss_date: form.license_iss_date,
        license_exp_date: form.license_exp_date,
      });
    } catch (err) {
      // Se cierra la sesión temporal para que el usuario pueda corregir y reintentar
      localStorage.removeItem("token");
      localStorage.removeItem("refresh_token");
      const text = get_error_text(
        err,
        "No se pudo registrar la licencia.",
        "El número de licencia ya está registrado."
      );
      set_error(
        `Tu cuenta se creó, pero la licencia no se pudo registrar: ${text} Corrige la licencia y vuelve a intentarlo.`
      );
      set_is_saving(false);
      return;
    }

    // Todo salió bien: se abre la sesión en la aplicación
    try {
      await login(username, form.password);
      navigate("/");
    } catch {
      navigate("/login");
    } finally {
      set_is_saving(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card register-card" onSubmit={handle_submit}>
        <h1>AxoMotor</h1>
        <p>Crea tu cuenta de conductor</p>

        {/* Si la cuenta ya se creó, estos datos quedan bloqueados */}
        <fieldset disabled={Boolean(created_user_id)} className="register-fieldset">
          <div className="register-grid">
            <div>
              <label>Nombre(s)</label>
              <input
                value={form.first_name}
                onChange={(e) => update("first_name", e.target.value)}
                minLength={2}
                maxLength={60}
                autoFocus
                required
              />
            </div>
            <div>
              <label>Apellidos</label>
              <input
                value={form.last_name}
                onChange={(e) => update("last_name", e.target.value)}
                minLength={2}
                maxLength={60}
                required
              />
            </div>
            <div>
              <label>Correo electrónico</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                maxLength={120}
                required
              />
            </div>
            <div>
              <label>Teléfono</label>
              <input
                value={form.phone_number}
                onChange={(e) => update("phone_number", e.target.value)}
                placeholder="+52 664-123-4567"
                maxLength={16}
                required
              />
            </div>
            <div>
              <label>Nombre de usuario</label>
              <input
                value={form.username}
                onChange={(e) => update("username", e.target.value)}
                minLength={3}
                maxLength={16}
                required
              />
            </div>
            <div />
            <div>
              <label>Contraseña</label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => update("password", e.target.value)}
                minLength={8}
                maxLength={120}
                required
              />
            </div>
            <div>
              <label>Confirmar contraseña</label>
              <input
                type="password"
                value={form.password_confirm}
                onChange={(e) => update("password_confirm", e.target.value)}
                minLength={8}
                maxLength={120}
                required
              />
            </div>
          </div>
        </fieldset>

        <h3 className="register-section">Licencia de conducir</h3>
        <div className="register-grid">
          <div>
            <label>Número de licencia</label>
            <input
              value={form.license_number}
              onChange={(e) => update("license_number", e.target.value)}
              inputMode="numeric"
              maxLength={20}
              required
            />
          </div>
          <div>
            <label>Clase</label>
            <select
              value={form.license_class}
              onChange={(e) => update("license_class", e.target.value)}
            >
              {LICENSE_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Fecha de expedición</label>
            <input
              type="date"
              value={form.license_iss_date}
              max={get_today()}
              onChange={(e) => update("license_iss_date", e.target.value)}
              required
            />
          </div>
          <div>
            <label>Fecha de vencimiento</label>
            <input
              type="date"
              value={form.license_exp_date}
              onChange={(e) => update("license_exp_date", e.target.value)}
              required
            />
          </div>
        </div>

        {error && <div className="error">{error}</div>}
        <button type="submit" disabled={is_saving}>
          {is_saving ? "Creando cuenta..." : "Crear cuenta"}
        </button>

        <p className="auth-switch">
          ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
        </p>
      </form>
    </div>
  );
}