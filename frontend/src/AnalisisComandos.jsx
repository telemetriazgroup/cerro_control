import { useEffect, useMemo, useState } from "react";
import Chart from "./Chart.jsx";
import { jget, jpost } from "./api.js";

const PRESETS = [
  "Bajar el CO₂ y subir el O₂",
  "Subir el CO₂",
  "Bajar el CO₂",
  "Subir el O₂",
  "Bajar el O₂",
  "Mantener la atmósfera",
];
const ZONAS = [1, 2, 3];
const FABRICA = { co2: { 1: 8, 2: 10, 3: 12 }, o2: { 1: 4, 2: 4, 3: 8 } };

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

function setZona(objetivos, gas, zona) {
  const v = objetivos?.[gas]?.[String(zona)] ?? objetivos?.[gas]?.[zona] ?? FABRICA[gas][zona];
  return v == null || v === "" ? null : Number(v);
}

function ultimoGas(puntos, gas, i) {
  for (let k = (puntos || []).length - 1; k >= 0; k--) {
    const v = (puntos[k][gas] || [])[i];
    if (v != null) return v;
  }
  return null;
}

function distanciaSet(puntos, zona, objetivos) {
  const i = zona - 1;
  const co2 = ultimoGas(puntos, "co2", i);
  const o2 = ultimoGas(puntos, "o2", i);
  const setCo2 = setZona(objetivos, "co2", zona);
  const setO2 = setZona(objetivos, "o2", zona);
  const partes = [];
  if (co2 != null && setCo2 != null) partes.push("CO₂ a " + Math.abs(co2 - setCo2).toFixed(1) + " del set " + setCo2);
  if (o2 != null && setO2 != null) partes.push("O₂ a " + Math.abs(o2 - setO2).toFixed(1) + " del set " + setO2);
  return partes.length ? partes.join(". ") + "." : "Sin lectura de esa zona en la ventana.";
}

function zonaNumero(valor) {
  const n = Number(valor);
  return n === 1 || n === 2 || n === 3 ? n : 0;
}

function textoZona(valor) {
  const n = zonaNumero(valor);
  return n ? "Zona " + n : "General";
}

function seriesZona(zona, objetivos, on) {
  const i = zona - 1;
  const setCo2 = setZona(objetivos, "co2", zona);
  const setO2 = setZona(objetivos, "o2", zona);
  return [
    { id: "z" + zona + "co2", label: "CO₂ zona " + zona, color: "#1b7f4a", on: on["z" + zona + "co2"] !== false, pick: p => (p.co2 || [])[i] },
    { id: "z" + zona + "o2", label: "O₂ zona " + zona, color: "#2563eb", on: on["z" + zona + "o2"] !== false, pick: p => (p.o2 || [])[i] },
    { id: "z" + zona + "setco2", label: "Set CO₂ " + (setCo2 == null ? "—" : setCo2), color: "#14532d", on: on["z" + zona + "setco2"] !== false, plano: true, pick: () => setCo2 },
    { id: "z" + zona + "seto2", label: "Set O₂ " + (setO2 == null ? "—" : setO2), color: "#1e3a8a", on: on["z" + zona + "seto2"] !== false, plano: true, pick: () => setO2 },
  ];
}

export default function AnalisisComandos({ hoy, onAviso }) {
  const dia = hoy || new Date().toISOString().slice(0, 10);
  const [desde, setDesde] = useState(dia + "T00:00");
  const [hasta, setHasta] = useState(dia + "T23:00");
  const [hueco, setHueco] = useState(60);
  const [zona, setZona] = useState("");
  const [data, setData] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [grupoId, setGrupoId] = useState("");
  const [elegidos, setElegidos] = useState({});
  const [preset, setPreset] = useState(PRESETS[0]);
  const [nombreLibre, setNombreLibre] = useState("");
  const [seriesOn, setSeriesOn] = useState({});
  const [guardados, setGuardados] = useState([]);

  useEffect(() => {
    const base = hoy || dia;
    const d = base + "T00:00";
    const h = base + "T23:00";
    setDesde(d);
    setHasta(h);
    buscar(d, h, hueco, zona);
  }, [hoy]);

  async function buscar(d = desde, h = hasta, huecoMin = hueco, zonaSel = zona) {
    setCargando(true);
    try {
      const q = new URLSearchParams({ desde: d, hasta: h, hueco: String(huecoMin) });
      if (zonaSel !== "" && zonaSel != null) q.set("zona", String(zonaSel));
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
  const objetivos = data?.objetivos || FABRICA;
  const textoObj = data?.objetivos_origen === "equipo"
    ? "Consigna del equipo."
    : data?.objetivos_origen === "panel"
      ? "Guardados en el panel."
      : "Valores de fábrica hasta que se guarden.";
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
            <p className="leyenda">Agrupa los comandos cuyo hueco no pasa el máximo. El valor de fábrica es 1 hora. Se puede dejar solo una zona, según lo asignado en el catálogo, para ver cómo esos comandos mueven el CO₂ y el O₂.</p>
          </div>
        </div>
        <form className="rango" onSubmit={ev => { ev.preventDefault(); buscar(); }}>
          <label>Desde<input type="datetime-local" step="3600" value={desde} onChange={e => setDesde(e.target.value)} /></label>
          <label>Hasta<input type="datetime-local" step="3600" value={hasta} onChange={e => setHasta(e.target.value)} /></label>
          <label>Hueco máximo (min)<input type="number" min="1" max="1440" value={hueco} onChange={e => setHueco(e.target.value)} /></label>
          <label>Zona
            <select value={zona} onChange={e => setZona(e.target.value)}>
              <option value="">Todas</option>
              <option value="1">Zona 1</option>
              <option value="2">Zona 2</option>
              <option value="3">Zona 3</option>
              <option value="0">General</option>
            </select>
          </label>
          <button className="primario" type="submit" disabled={cargando}>{cargando ? "Buscando…" : "Agrupar"}</button>
        </form>
        {data && !cargando && (
          <p className="leyenda" style={{ marginTop: 10 }}>
            {data.desde} — {data.hasta} · {data.total} {data.total === 1 ? "comando" : "comandos"} · {data.grupos.length} {data.grupos.length === 1 ? "grupo" : "grupos"} · hueco {data.hueco} min
            {data.zona == null ? " · todas las zonas" : " · " + textoZona(data.zona)}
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
              Cada zona va en su gráfica, con el set de CO₂ y de O₂ en línea punteada. {textoObj}
              Al inicio {textoGas(grupo.inicio_gas)}. Al cierre {textoGas(grupo.fin_gas)}. Cambio {textoDelta(grupo.delta)}.
            </p>
            {grupo.puntos?.length ? (
              <div className="graficas-zona">
                {ZONAS.map(zona => {
                  const series = seriesZona(zona, objetivos, seriesOn);
                  return (
                    <div className={"grafica-zona" + (zonaNumero(data.zona) === zona ? " activa" : "")} key={zona}>
                      <h3>Zona {zona}</h3>
                      <p className="leyenda">{distanciaSet(grupo.puntos, zona, objetivos)}</p>
                      <div className="series gases-analisis">
                        {series.map(s => (
                          <label key={s.id}>
                            <input type="checkbox" checked={s.on} onChange={e => setSeriesOn({ ...seriesOn, [s.id]: e.target.checked })} />
                            <span className="muestra" style={{ background: s.color }} />
                            {s.label}
                          </label>
                        ))}
                      </div>
                      <Chart
                        puntos={grupo.puntos}
                        series={series}
                        modo="gas"
                        titulo={"CO₂ y O₂ de la zona " + zona + " frente a su set"}
                        archivo={"grupo-" + grupo.id + "-zona-" + zona}
                        marcas={marcas.map(m => {
                          const cmd = (grupo.comandos || []).find(c => String(c.n) === String(m.label));
                          const deZona = zonaNumero(cmd?.zona) === zona;
                          return { ...m, fuerte: m.fuerte && (data.zona != null || deZona), color: deZona || data.zona != null ? m.color : "#cbd5e1" };
                        })}
                        alto={320}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="leyenda">No hay lecturas de gas en la ventana de este grupo.</p>
            )}
          </section>

          <section className="bloque">
            <div className="tope">
              <div>
                <h2>Línea de tiempo</h2>
                <p className="leyenda">Cada paso muestra el comando, su zona y cómo quedaron los gases hasta el siguiente. Se pueden elegir los de una zona sin marcarlos uno por uno.</p>
              </div>
              <div className="rango">
                {[1, 2, 3, 0].map(z => (
                  <button className="secundario" type="button" key={z} onClick={() => {
                    const mapa = {};
                    grupo.comandos.forEach(c => { mapa[c.id] = zonaNumero(c.zona) === z; });
                    setElegidos(mapa);
                  }}>{z ? "Zona " + z : "Generales"}</button>
                ))}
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
                    <span>{textoZona(c.zona)} · {c.fecha} · {c.origen} · {c.respuesta || "sin respuesta"} · hueco {huecoTexto(c.hueco_s)}</span>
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
