import { useEffect, useMemo, useState } from "react";
import Chart from "./Chart.jsx";
import { jget, jpost } from "./api.js";

const GASES = [
  ["co2", 0, "CO₂ zona 1", "#1b7f4a"],
  ["co2", 1, "CO₂ zona 2", "#3d9b68"],
  ["co2", 2, "CO₂ zona 3", "#8fbf7a"],
  ["o2", 0, "O₂ zona 1", "#2563eb"],
  ["o2", 1, "O₂ zona 2", "#60a5fa"],
  ["o2", 2, "O₂ zona 3", "#93c5fd"],
];
const PRESETS = [
  "Bajar el CO₂ y subir el O₂",
  "Subir el CO₂",
  "Bajar el CO₂",
  "Subir el O₂",
  "Bajar el O₂",
  "Mantener la atmósfera",
];

function textoGas(gases) {
  const g = gases || {};
  const partes = [];
  for (let i = 0; i < 3; i++) {
    const co2 = g.co2?.[i];
    const o2 = g.o2?.[i];
    partes.push("Z" + (i + 1) + " CO₂ " + (co2 == null ? "—" : Number(co2).toFixed(1)) + " · O₂ " + (o2 == null ? "—" : Number(o2).toFixed(1)));
  }
  return partes.join("  ");
}

function textoDelta(delta) {
  const d = delta || {};
  const partes = [];
  for (let i = 0; i < 3; i++) {
    const co2 = d.co2?.[i];
    const o2 = d.o2?.[i];
    const a = co2 == null ? "—" : ((co2 > 0 ? "+" : "") + Number(co2).toFixed(1));
    const b = o2 == null ? "—" : ((o2 > 0 ? "+" : "") + Number(o2).toFixed(1));
    partes.push("Z" + (i + 1) + " CO₂ " + a + " · O₂ " + b);
  }
  return partes.join("  ");
}

function huecoTexto(seg) {
  if (seg == null) return "—";
  if (seg < 90) return Math.round(seg) + " s";
  if (seg < 3600) return Math.round(seg / 60) + " min";
  const h = Math.floor(seg / 3600);
  const m = Math.round((seg % 3600) / 60);
  return m ? h + " h " + m + " min" : h + " h";
}

export default function AnalisisComandos({ hoy, onAviso }) {
  const dia = hoy || new Date().toISOString().slice(0, 10);
  const [desde, setDesde] = useState(dia + "T00:00");
  const [hasta, setHasta] = useState(dia + "T23:00");
  const [hueco, setHueco] = useState(60);
  const [data, setData] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [grupoId, setGrupoId] = useState("");
  const [elegidos, setElegidos] = useState({});
  const [preset, setPreset] = useState(PRESETS[0]);
  const [nombreLibre, setNombreLibre] = useState("");
  const [gasesOn, setGasesOn] = useState(() => Object.fromEntries(GASES.map(g => [g[0] + g[1], true])));
  const [guardados, setGuardados] = useState([]);

  useEffect(() => {
    const base = hoy || dia;
    const d = base + "T00:00";
    const h = base + "T23:00";
    setDesde(d);
    setHasta(h);
    buscar(d, h, hueco);
  }, [hoy]);

  async function buscar(d = desde, h = hasta, huecoMin = hueco) {
    setCargando(true);
    try {
      const q = new URLSearchParams({ desde: d, hasta: h, hueco: String(huecoMin) });
      const resp = await jget("/analisis-comandos?" + q.toString());
      setData(resp);
      setGuardados(resp.comportamientos || []);
      const primero = (resp.grupos || [])[0];
      abrirGrupo(primero);
    } catch (e) { onAviso(e.message, true); }
    finally { setCargando(false); }
  }

  function abrirGrupo(grupo) {
    if (!grupo) {
      setGrupoId("");
      setElegidos({});
      return;
    }
    setGrupoId(grupo.id);
    const mapa = {};
    (grupo.comandos || []).forEach(c => { mapa[c.id] = true; });
    setElegidos(mapa);
  }

  const grupo = (data?.grupos || []).find(g => g.id === grupoId) || null;
  const series = useMemo(() => GASES.map(g => ({
    id: g[0] + g[1],
    label: g[2],
    color: g[3],
    on: gasesOn[g[0] + g[1]] !== false,
    pick: p => (p[g[0]] || [])[g[1]],
  })), [gasesOn]);
  const marcas = useMemo(() => (grupo?.comandos || []).map(c => ({
    t: c.t,
    label: String(c.n),
    fuerte: !!elegidos[c.id],
    color: elegidos[c.id] ? "#111827" : "#cbd5e1",
  })), [grupo, elegidos]);
  const idsElegidos = (grupo?.comandos || []).filter(c => elegidos[c.id]).map(c => c.id);
  const nombre = preset === "otro" ? nombreLibre.trim() : preset;

  async function guardar() {
    if (!idsElegidos.length) {
      onAviso("Hay que elegir al menos un comando.", true);
      return;
    }
    if (!nombre) {
      onAviso("El comportamiento necesita un nombre.", true);
      return;
    }
    try {
      const resp = await jpost("/comportamientos", {
        nombre,
        ids: idsElegidos,
        hueco: Number(hueco),
        desde,
        hasta,
      });
      setGuardados(resp.comportamientos || []);
      onAviso("Comportamiento guardado.");
    } catch (e) { onAviso(e.message, true); }
  }

  async function quitar(id) {
    try {
      const resp = await jpost("/comportamientos/quitar", { id });
      setGuardados(resp.comportamientos || []);
      onAviso("Comportamiento quitado.");
    } catch (e) { onAviso(e.message, true); }
  }

  return (
    <>
      <section className="bloque">
        <div className="tope">
          <div>
            <h2>Análisis por tiempo</h2>
            <p className="leyenda">Agrupa los comandos cuyo hueco no pasa el máximo. El valor de fábrica es 1 hora. Cada grupo muestra cómo se movieron el CO₂ y el O₂.</p>
          </div>
        </div>
        <form className="rango" onSubmit={ev => { ev.preventDefault(); buscar(); }}>
          <label>Desde<input type="datetime-local" step="3600" value={desde} onChange={e => setDesde(e.target.value)} /></label>
          <label>Hasta<input type="datetime-local" step="3600" value={hasta} onChange={e => setHasta(e.target.value)} /></label>
          <label>Hueco máximo (min)<input type="number" min="1" max="1440" value={hueco} onChange={e => setHueco(e.target.value)} /></label>
          <button className="primario" type="submit" disabled={cargando}>{cargando ? "Buscando…" : "Agrupar"}</button>
        </form>
        {data && !cargando && (
          <p className="leyenda" style={{ marginTop: 10 }}>
            {data.desde} — {data.hasta} · {data.total} {data.total === 1 ? "comando" : "comandos"} · {data.grupos.length} {data.grupos.length === 1 ? "grupo" : "grupos"} · hueco {data.hueco} min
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

      {!cargando && data && (
        <section className="bloque">
          <h2>Grupos</h2>
          <p className="leyenda">Un grupo nuevo empieza cuando el siguiente comando llega después del hueco máximo.</p>
          {!data.grupos.length && <p className="leyenda">No hay comandos en ese rango.</p>}
          <div className="lista">
            {data.grupos.map(g => (
              <button type="button" key={g.id} className={"grupo-cmd" + (g.id === grupoId ? " activo" : "")} onClick={() => abrirGrupo(g)}>
                <strong>{g.id.toUpperCase()} · {g.n} {g.n === 1 ? "comando" : "comandos"}</strong>
                <span>{g.desde_fecha} → {g.hasta_fecha}</span>
                <span className="meta">{textoDelta(g.delta)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!cargando && grupo && (
        <>
          <section className="bloque">
            <h2>Evolución del grupo</h2>
            <p className="leyenda">
              Ventana {grupo.ventana_desde_fecha} → {grupo.ventana_hasta_fecha}. Las líneas verticales marcan cada comando.
              Al inicio {textoGas(grupo.inicio_gas)}. Al cierre {textoGas(grupo.fin_gas)}. Cambio {textoDelta(grupo.delta)}.
            </p>
            <div className="series gases-analisis" style={{ marginBottom: 10 }}>
              {GASES.map(g => (
                <label key={g[0] + g[1]}>
                  <input type="checkbox" checked={gasesOn[g[0] + g[1]] !== false} onChange={e => setGasesOn({ ...gasesOn, [g[0] + g[1]]: e.target.checked })} />
                  <span className="muestra" style={{ background: g[3] }} />
                  {g[2]}
                </label>
              ))}
            </div>
            {grupo.puntos?.length ? (
              <Chart puntos={grupo.puntos} series={series} modo="gas" titulo="CO₂ y O₂ durante el grupo" archivo={"grupo-" + grupo.id} marcas={marcas} />
            ) : (
              <p className="leyenda">No hay lecturas de gas en la ventana de este grupo.</p>
            )}
          </section>

          <section className="bloque">
            <div className="tope">
              <div>
                <h2>Línea de tiempo</h2>
                <p className="leyenda">Cada paso muestra el comando y cómo quedaron los gases hasta el siguiente. Marca todos o algunos para definir el comportamiento.</p>
              </div>
              <div className="rango">
                <button className="secundario" type="button" onClick={() => {
                  const mapa = {};
                  grupo.comandos.forEach(c => { mapa[c.id] = true; });
                  setElegidos(mapa);
                }}>Todos</button>
                <button className="secundario" type="button" onClick={() => setElegidos({})}>Ninguno</button>
              </div>
            </div>
            <div className="linea-tiempo">
              {grupo.comandos.map(c => (
                <label className={"paso-tiempo" + (elegidos[c.id] ? " on" : "")} key={c.id}>
                  <input type="checkbox" checked={!!elegidos[c.id]} onChange={e => setElegidos({ ...elegidos, [c.id]: e.target.checked })} />
                  <div>
                    <strong>{c.n}. {c.titulo || c.trama}</strong>
                    <span className="mono">{c.trama}</span>
                    <span>{c.fecha} · {c.origen} · {c.respuesta || "sin respuesta"} · hueco {huecoTexto(c.hueco_s)}</span>
                    <span>Al comando: {textoGas(c.gases)}</span>
                    <span>Hasta {c.hasta_fecha || "el cierre"}: {textoGas(c.gases_despues)} · {textoDelta(c.delta)}</span>
                  </div>
                </label>
              ))}
            </div>
            <form className="rango" style={{ marginTop: 16 }} onSubmit={ev => { ev.preventDefault(); guardar(); }}>
              <label>Comportamiento
                <select value={preset} onChange={e => setPreset(e.target.value)}>
                  {PRESETS.map(p => <option key={p} value={p}>{p}</option>)}
                  <option value="otro">Otro</option>
                </select>
              </label>
              {preset === "otro" && (
                <label>Nombre<input value={nombreLibre} onChange={e => setNombreLibre(e.target.value)} placeholder="Ej. bajar el CO₂ y subir el O₂" /></label>
              )}
              <button className="primario" type="submit">Guardar selección</button>
            </form>
          </section>
        </>
      )}

      <section className="bloque">
        <h2>Comportamientos guardados</h2>
        <p className="leyenda">Cada ficha junta los comandos elegidos y el nombre del efecto que se buscaba.</p>
        {!guardados.length && <p className="leyenda">Todavía no hay comportamientos guardados.</p>}
        <div className="lista">
          {guardados.map(item => (
            <div className="fila comportamiento" key={item.id}>
              <div>
                <strong>{item.nombre}</strong>
                <span className="meta">{item.creado_fecha} · {(item.comandos || []).length} {(item.comandos || []).length === 1 ? "comando" : "comandos"} · {item.usuario || "—"}</span>
                <span className="mono">{(item.comandos || []).map(c => c.trama).join(" · ")}</span>
              </div>
              <button className="secundario" type="button" onClick={() => quitar(item.id)}>Quitar</button>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
