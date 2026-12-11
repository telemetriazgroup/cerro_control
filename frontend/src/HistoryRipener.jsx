import { useEffect, useMemo, useRef, useState } from "react";
import Chart from "./Chart.jsx";
import { jget, ruta, textoNum } from "./api.js";

const SERIES = [
  ["set_point", "Setpoint", "#7c5cbf"],
  ["retorno", "Retorno", "#38bdf8"],
  ["sp_humedad", "Set humedad", "#0284c7"],
  ["humedad", "Humedad", "#0ea5e9"],
  ["co2", "CO₂", "#1b7f4a"],
  ["etileno", "Etileno", "#b7791f"],
  ["suministro", "Suministro", "#3b82f6"],
  ["o2", "O₂", "#2563eb"],
];

const COLUMNAS = [
  ["power", "Power"],
  ["set_point", "Setpoint"],
  ["suministro", "Suministro"],
  ["retorno", "Retorno"],
  ["evaporador", "Evaporador"],
  ["condensador", "Condensador"],
  ["sensor_1", "USDA 1"],
  ["sensor_2", "USDA 2"],
  ["sensor_3", "USDA 3"],
  ["sensor_4", "USDA 4"],
  ["humedad", "Humedad"],
  ["ventilacion", "Ventilación"],
  ["co2", "CO₂"],
  ["o2", "O₂"],
  ["sp_humedad", "Set humedad"],
  ["sp_co2", "Set CO₂"],
  ["sp_etileno", "Set etileno"],
  ["etileno", "Etileno"],
];

function serieVal(clave, label, color, on) {
  return {
    id: clave,
    label,
    color,
    on,
    pick: p => (p.valores || {})[clave],
  };
}

function textoCampo(campos, clave) {
  const c = (campos || []).find(x => x.clave === clave) || {};
  if (clave === "power") {
    if (c.texto === "Encendido" || c.clase === "on") return "ON";
    if (c.texto === "Apagado" || c.clase === "off") return "OFF";
    return "—";
  }
  if (c.valor == null || c.texto === "NA") return "—";
  return textoNum(c.valor);
}

export default function HistoryRipener({ hoy, onAviso }) {
  const dia = hoy || new Date().toISOString().slice(0, 10);
  const [desde, setDesde] = useState(dia + "T00:00");
  const [hasta, setHasta] = useState(dia + "T23:00");
  const [data, setData] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [on, setOn] = useState(() => Object.fromEntries(SERIES.map(s => [s[0], ["set_point", "retorno", "humedad", "co2", "etileno"].includes(s[0])])));
  const cargado = useRef(false);

  useEffect(() => {
    if (!hoy || cargado.current) return;
    cargado.current = true;
    const d = hoy + "T00:00";
    const h = hoy + "T23:00";
    setDesde(d);
    setHasta(h);
    buscar(d, h);
  }, [hoy]);

  async function buscar(d = desde, h = hasta) {
    setCargando(true);
    try {
      const q = new URLSearchParams({ desde: d, hasta: h, completo: "1" });
      setData(await jget("/lecturas-ripener?" + q.toString()));
    } catch (e) { onAviso(e.message, true); }
    finally { setCargando(false); }
  }

  const series = useMemo(
    () => SERIES.map(s => serieVal(s[0], s[1], s[2], on[s[0]] !== false)),
    [on],
  );
  const puntos = data?.puntos || [];

  function reporte(formato) {
    const q = new URLSearchParams({ desde, hasta, formato });
    window.location.href = ruta("/reporte-ripener?" + q.toString());
  }

  return (
    <>
      <section className="bloque">
        <div className="tope">
          <div>
            <h2>Histórico Ripener</h2>
            <p className="leyenda">Serie del bloque RIPENER (mad_1…mad_18). Independiente del histórico de atmósfera controlada.</p>
          </div>
          <div className="rango">
            <button className="secundario" type="button" onClick={() => reporte("xlsx")}>Excel</button>
            <button className="secundario" type="button" onClick={() => reporte("pdf")}>PDF</button>
          </div>
        </div>
        <form className="rango" onSubmit={ev => { ev.preventDefault(); buscar(); }}>
          <label>Desde<input type="datetime-local" step="3600" value={desde} onChange={e => setDesde(e.target.value)} /></label>
          <label>Hasta<input type="datetime-local" step="3600" value={hasta} onChange={e => setHasta(e.target.value)} /></label>
          <button className="primario" type="submit" disabled={cargando}>{cargando ? "Buscando…" : "Buscar"}</button>
        </form>
        {data && !cargando && (
          <p className="leyenda" style={{ marginTop: 10 }}>
            {data.desde} — {data.hasta} · {data.total} {data.total === 1 ? "registro" : "registros"} · {data.grafica} en la serie
            {data.aviso ? " · " + data.aviso : ""}
          </p>
        )}
      </section>

      {cargando && (
        <div className="cargando" role="status">
          <span className="giro" />
          Buscando información…
        </div>
      )}

      {!cargando && (
        <section className="bloque">
          <h3 className="kicker">Gráfica</h3>
          <div className="rango" style={{ marginBottom: 10 }}>
            {SERIES.map(([clave, label]) => (
              <label key={clave} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                <input type="checkbox" checked={on[clave] !== false} onChange={e => setOn({ ...on, [clave]: e.target.checked })} />
                {label}
              </label>
            ))}
          </div>
          <Chart puntos={puntos} series={series} modo="temp" archivo="ripener" titulo="Serie principal del RIPENER. Escala automática." />
        </section>
      )}

      {!cargando && (
        <section className="bloque">
          <h3 className="kicker">Datos en tabla</h3>
          <p className="leyenda">Lo más reciente queda arriba. Los 18 campos del RIPENER.</p>
          <div className="tabla-marco">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  {COLUMNAS.map(([clave, nombre]) => <th key={clave}>{nombre}</th>)}
                </tr>
              </thead>
              <tbody>
                {(data?.tabla || []).length ? (data.tabla || []).map((fila, i) => (
                  <tr key={(fila.t || "") + i}>
                    <td>{fila.fecha || fila.t || "—"}</td>
                    {COLUMNAS.map(([clave]) => (
                      <td key={clave}>{textoCampo(fila.campos, clave)}</td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={COLUMNAS.length + 1}>Sin lecturas Ripener en el rango.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
