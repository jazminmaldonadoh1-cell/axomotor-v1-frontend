import { useState } from "react";
import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";
import Sidebar from "./Sidebar";

export default function Layout() {
  // Controla si el menú lateral está abierto en pantallas angostas
  const [is_menu_open, set_is_menu_open] = useState(false);

  return (
    <div className="app-shell">
      <Sidebar is_open={is_menu_open} on_close={() => set_is_menu_open(false)} />
      <div
        className={is_menu_open ? "side-overlay show" : "side-overlay"}
        onClick={() => set_is_menu_open(false)}
      />
      <div className="app-main">
        <Navbar on_menu_click={() => set_is_menu_open(true)} />
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}