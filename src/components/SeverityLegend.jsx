import { SEVERITY, SEVERITY_COLOR } from "../utils/labels";

// Leyenda de colores por severidad para los mapas
export default function SeverityLegend({ children }) {
  return (
    <div className="map-legend">
      {Object.entries(SEVERITY).map(([key, { label }]) => (
        <span key={key}>
          <i style={{ background: SEVERITY_COLOR[key] }} />
          {label}
        </span>
      ))}
      {children}
    </div>
  );
}
