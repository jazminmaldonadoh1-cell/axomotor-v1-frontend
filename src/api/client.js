import axios from "axios";

const base_url = import.meta.env.VITE_API_URL;

const api = axios.create({ baseURL: base_url });

// Cliente aparte, sin interceptores, para renovar tokens sin entrar en un ciclo
const refresh_client = axios.create({ baseURL: base_url });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function clear_session_and_redirect() {
  localStorage.removeItem("token");
  localStorage.removeItem("refresh_token");
  window.location.href = "/login";
}

// Si varias peticiones fallan a la vez, solo se renueva una vez y las demás esperan
let refresh_promise = null;

function renew_tokens() {
  if (!refresh_promise) {
    const refresh_token = localStorage.getItem("refresh_token");
    refresh_promise = refresh_client
      .post("/auth/refresh", { refresh_token })
      .then(({ data }) => {
        localStorage.setItem("token", data.access_token);
        localStorage.setItem("refresh_token", data.refresh_token);
        return data.access_token;
      })
      .finally(() => {
        refresh_promise = null;
      });
  }
  return refresh_promise;
}

// Si el token de acceso expira (dura 30 min), se renueva solo con el refresh_token.
// Solo si la renovación falla se cierra la sesión.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original_request = error.config;
    const is_auth_route =
      original_request?.url?.includes("/auth/token") ||
      original_request?.url?.includes("/auth/refresh");

    const can_refresh =
      error.response?.status === 401 &&
      !is_auth_route &&
      !original_request._retried &&
      localStorage.getItem("refresh_token");

    if (!can_refresh) {
      // Sin refresh_token disponible: se cierra la sesión como antes
      if (
        error.response?.status === 401 &&
        !is_auth_route &&
        localStorage.getItem("token")
      ) {
        clear_session_and_redirect();
      }
      return Promise.reject(error);
    }

    original_request._retried = true;
    try {
      const new_token = await renew_tokens();
      original_request.headers.Authorization = `Bearer ${new_token}`;
      return api(original_request);
    } catch (refresh_error) {
      clear_session_and_redirect();
      return Promise.reject(refresh_error);
    }
  }
);

export default api;