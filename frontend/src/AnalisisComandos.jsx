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
  "Enciende y apaga la válvula para elevar el CO₂",
];
const ZONAS = [1, 2, 3];
const CUBOS = [0, 1, 2, 3];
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

function deltaGases(inicio, fin) {
  const salida = { co2: [], o2: [] };
  for (const gas of ["co2", "o2"]) {
    const a = inicio?.[gas] || [];
    const b = fin?.[gas] || [];
    for (let i = 0; i < 3; i++) {
      if (a[i] == null || b[i] == null) salida[gas].push(null);
      else salida[gas].push(Math.round((Number(b[i]) - Number(a[i])) * 100) / 100);
    }
  }
  return salida;
}

function cuandoSubio(puntos, gas, zona, desde, hasta, umbral = 0.15) {
  const i = zona - 1;
  const serie = [];
  for (const punto of puntos || []) {
    if (desde && punto.t < desde) continue;
    if (hasta && punto.t > hasta) continue;
    const v = (punto[gas] || [])[i];
    if (v == null) continue;
    serie.push({ t: punto.t, v: Number(v) });
  }
  if (serie.length < 2) return null;
  const base = serie[0].v;
  let pico = serie[0];
  let subio = null;
  for (const item of serie) {
    if (item.v > pico.v) pico = item;
    if (!subio && item.v >= base + umbral) subio = item;
  }
  return {
    inicio: base,
    pico: pico.v,
    delta: Math.round((pico.v - base) * 100) / 100,
    subio: subio?.t || null,
    picoEn: pico.t,
  };
}

function textoSubida(info, gas, zona) {
  if (!info) return gas.toUpperCase() + " zona " + zona + ": sin serie en ese tramo.";
  const nombre = gas === "co2" ? "CO₂" : "O₂";
  if (!info.subio) {
    return nombre + " zona " + zona + " partió en " + info.inicio.toFixed(1) + " y no subió en ese tramo.";
  }
  return nombre + " zona " + zona + " partió en " + info.inicio.toFixed(1) + ", empezó a subir en " + info.subio.replace("T", " ") + " y llegó a " + info.pico.toFixed(1) + ".";
}

function segundosEntre(a, b) {
  if (!a?.t || !b?.t) return null;
  return (new Date(b.t).getTime() - new Date(a.t).getTime()) / 1000;
}

function PasoComando({
  c, elegido, onElegir, onZona, onArchivar, onDesde, onHasta, marcaDesde, marcaHasta, compacto,
}) {
  return (
    <div className={"paso-tiempo" + (elegido ? " on" : "") + (c.lectura ? " lectura" : "")}>
      <input type="checkbox" checked={!!elegido} onChange={e => onElegir(c.id, e.target.checked)} />
      <div>
        <strong>{c.n}. {c.titulo || c.trama}</strong>
        <span className="mono">{c.trama}</span>
        <span>{c.accion || "Comando"} · {textoZona(c.zona)} · {c.fecha} · {c.origen} · {c.respuesta || "sin respuesta"} · desde el anterior {huecoTexto(c.hueco_s)}</span>
        {!compacto && <span>Al comando: {textoGas(c.gases)}</span>}
        {!compacto && <span>Hasta {c.hasta_fecha || "el cierre"}: {textoGas(c.gases_despues)} · {textoDelta(c.delta)}</span>}
        <div className="paso-acciones">
          <label>Zona
            <select value={zonaNumero(c.zona)} onChange={e => onZona(c, Number(e.target.value))}>
              <option value={0}>General</option>
              <option value={1}>Zona 1</option>
              <option value={2}>Zona 2</option>
              <option value={3}>Zona 3</option>
            </select>
          </label>
          <button className="secundario" type="button" onClick={() => onArchivar(c)}>{c.archivado ? "Restaurar" : "Archivar"}</button>
          <button className={"secundario" + (marcaDesde === c.id ? " activa-marca" : "")} type="button" onClick={() => onDesde(c.id)}>Desde</button>
          <button className={"secundario" + (marcaHasta === c.id ? " activa-marca" : "")} type="button" onClick={() => onHasta(c.id)}>Hasta</button>
        </div>
      </div>
    </div>
  );
}

export default function AnalisisComandos({ hoy, onAviso }) {
  const dia = hoy || new Date().toISOString().slice(0, 10);
  const [desde, setDesde] = useState(dia + "T00:00");
  const [hasta, setHasta] = useState(dia + "T23:00");
  const [hueco, setHueco] = useState(60);
  const [zona, setZona] = useState("");
  const [ocultarLecturas, setOcultarLecturas] = useState(false);
  const [ocultarArchivados, setOcultarArchivados] = useState(true);
  const [data, setData] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [grupoId, setGrupoId] = useState("");
  const [elegidos, setElegidos] = useState({});
  const [preset, setPreset] = useState(PRESETS[0]);
  const [nombreLibre, setNombreLibre] = useState("");
  const [seriesOn, setSeriesOn] = useState({});
  const [guardados, setGuardados] = useState([]);
  const [compDesde, setCompDesde] = useState("");
  const [compHasta, setCompHasta] = useState("");

  useEffect(() => {
    const base = hoy || dia;
    const d = base + "T00:00";
    const h = base + "T23:00";
    setDesde(d);
    setHasta(h);
    buscar(d, h, hueco, zona, ocultarLecturas, ocultarArchivados);
  }, [hoy]);

  async function buscar(d = desde, h = hasta, huecoMin = hueco, zonaSel = zona, lecturas = ocultarLecturas, archivados = ocultarArchivados, grupoPref = grupoId) {
    setCargando(true);
    try {
      const q = new URLSearchParams({ desde: d, hasta: h, hueco: String(huecoMin) });
      if (zonaSel !== "" && zonaSel != null) q.set("zona", String(zonaSel));
      if (lecturas) q.set("ocultar_lecturas", "1");
      if (archivados) q.set("ocultar_archivados", "1");
      const resp = await jget("/analisis-comandos?" + q.toString());
      setData(resp);
      setGuardados(resp.comportamientos || []);
      const grupos = resp.grupos || [];
      const elegido = grupos.find(g => g.id === grupoPref) || grupos[0];
      abrirGrupo(elegido);
    } catch (e) { onAviso(e.message, true); }
    finally { setCargando(false); }
  }

  function abrirGrupo(grupo) {
    if (!grupo) {
      setGrupoId("");
      setElegidos({});
      setCompDesde("");
      setCompHasta("");
      return;
    }
    setGrupoId(grupo.id);
    const mapa = {};
    (grupo.comandos || []).forEach(c => { mapa[c.id] = true; });
    setElegidos(mapa);
    setCompDesde(grupo.comandos?.[0]?.id || "");
    setCompHasta(grupo.comandos?.[grupo.comandos.length - 1]?.id || "");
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
  const comandosElegidos = (grupo?.comandos || []).filter(c => elegidos[c.id]);
  const idsElegidos = comandosElegidos.map(c => c.id);
  const nombre = preset === "otro" ? nombreLibre.trim() : preset;
  const porZona = useMemo(() => {
    const mapa = { 0: [], 1: [], 2: [], 3: [] };
    (grupo?.comandos || []).forEach(c => { mapa[zonaNumero(c.zona)].push(c); });
    return mapa;
  }, [grupo]);

  const cmdDesde = (grupo?.comandos || []).find(c => c.id === compDesde) || comandosElegidos[0] || null;
  const cmdHasta = (grupo?.comandos || []).find(c => c.id === compHasta) || comandosElegidos[comandosElegidos.length - 1] || null;
  const comparacion = useMemo(() => {
    if (!grupo || !cmdDesde || !cmdHasta) return null;
    const a = cmdDesde.t <= cmdHasta.t ? cmdDesde : cmdHasta;
    const b = cmdDesde.t <= cmdHasta.t ? cmdHasta : cmdDesde;
    const finGas = b.gases_despues || b.gases;
    const subidas = [];
    for (const z of ZONAS) {
      subidas.push(textoSubida(cuandoSubio(grupo.puntos, "co2", z, a.t, b.hasta || b.t), "co2", z));
      subidas.push(textoSubida(cuandoSubio(grupo.puntos, "o2", z, a.t, b.hasta || b.t), "o2", z));
    }
    const tramo = (grupo.comandos || []).filter(c => c.t >= a.t && c.t <= b.t);
    return {
      a, b,
      segundos: segundosEntre(a, b),
      delta: deltaGases(a.gases, finGas),
      inicio: a.gases,
      fin: finGas,
      subidas,
      acciones: tramo.map(c => c.n + ". " + (c.accion || c.trama)),
    };
  }, [grupo, cmdDesde, cmdHasta]);

  const borrador = useMemo(() => {
    if (!comandosElegidos.length) return null;
    const primero = comandosElegidos[0];
    const ultimo = comandosElegidos[comandosElegidos.length - 1];
    return {
      n: comandosElegidos.length,
      segundos: segundosEntre(primero, ultimo),
      delta: deltaGases(primero.gases, ultimo.gases_despues || ultimo.gases),
      acciones: comandosElegidos.map((c, i) => {
        const prev = i ? comandosElegidos[i - 1] : null;
        const espera = prev ? segundosEntre(prev, c) : null;
        return {
          id: c.id,
          texto: c.n + ". " + (c.accion || c.trama) + " · " + textoZona(c.zona) + (espera == null ? "" : " · " + huecoTexto(espera) + " después del anterior elegido"),
        };
      }),
    };
  }, [comandosElegidos]);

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
      onAviso("Borrador guardado.");
    } catch (e) { onAviso(e.message, true); }
  }

  async function quitar(id) {
    try {
      const resp = await jpost("/comportamientos/quitar", { id });
      setGuardados(resp.comportamientos || []);
      onAviso("Comportamiento quitado.");
    } catch (e) { onAviso(e.message, true); }
  }

  async function moverZona(cmd, zonaNueva) {
    try {
      await jpost("/comandos/zona", { trama: cmd.trama, zona: zonaNueva, titulo: cmd.titulo || cmd.trama });
      onAviso("Comando pasado a " + textoZona(zonaNueva) + ".");
      await buscar();
    } catch (e) { onAviso(e.message, true); }
  }

  async function archivar(cmd) {
    try {
      const archivado = !cmd.archivado;
      await jpost("/comandos/archivar", { trama: cmd.trama, titulo: cmd.titulo || cmd.trama, archivado });
      onAviso(archivado ? "Comando archivado." : "Comando restaurado.");
      await buscar();
    } catch (e) { onAviso(e.message, true); }
  }

  function marcar(id, valor) {
    setElegidos({ ...elegidos, [id]: valor });
  }

  const pasoProps = {
    onElegir: marcar,
    onZona: moverZona,
    onArchivar: archivar,
    onDesde: setCompDesde,
    onHasta: setCompHasta,
    marcaDesde: compDesde,
    marcaHasta: compHasta,
  };

  return (
    <>
      <section className="bloque">
        <div className="tope">
          <div>
            <h2>Análisis por tiempo</h2>
            <p className="leyenda">Primero se separan los comandos por zona. ZONA111, ZONA222 y ZONA333 leen sensores y se pueden ocultar para dejar solo los que mueven los gases. Después se compara el tiempo entre comandos y el efecto de esa combinación sobre el CO₂ y el O₂.</p>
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
          <label className="check-linea">
            <input type="checkbox" checked={ocultarLecturas} onChange={e => { setOcultarLecturas(e.target.checked); buscar(desde, hasta, hueco, zona, e.target.checked, ocultarArchivados); }} />
            Ocultar lecturas de zona
          </label>
          <label className="check-linea">
            <input type="checkbox" checked={ocultarArchivados} onChange={e => { setOcultarArchivados(e.target.checked); buscar(desde, hasta, hueco, zona, ocultarLecturas, e.target.checked); }} />
            Ocultar archivados
          </label>
          <button className="primario" type="submit" disabled={cargando}>{cargando ? "Buscando…" : "Agrupar"}</button>
        </form>
        {data && !cargando && (
          <p className="leyenda" style={{ marginTop: 10 }}>
            {data.desde} — {data.hasta} · {data.total} {data.total === 1 ? "comando" : "comandos"} · {data.grupos.length} {data.grupos.length === 1 ? "grupo" : "grupos"} · hueco {data.hueco} min
            {data.zona == null ? " · todas las zonas" : " · " + textoZona(data.zona)}
            {data.ocultar_lecturas ? " · sin lecturas de zona" : ""}
            {data.ocultar_archivados ? " · sin archivados" : ""}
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
                <h2>Comandos por zona</h2>
                <p className="leyenda">Cada zona lista sus comandos. Desde aquí se pasa un comando de general a una zona, de una zona a general, o se archiva.</p>
              </div>
            </div>
            <div className="zonas-cmd">
              {CUBOS.map(z => (
                <div className="zona-cmd" key={z}>
                  <h3>{textoZona(z)} · {porZona[z].length}</h3>
                  {!porZona[z].length && <p className="leyenda">No hay comandos en esta zona.</p>}
                  <div className="linea-tiempo">
                    {porZona[z].map(c => (
                      <PasoComando key={c.id} c={c} elegido={elegidos[c.id]} compacto {...pasoProps} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bloque">
            <div className="tope">
              <div>
                <h2>Línea de tiempo</h2>
                <p className="leyenda">El orden real muestra qué accionó cada comando y cuánto tiempo pasó desde el anterior. Desde y Hasta marcan el tramo a comparar.</p>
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
                  grupo.comandos.forEach(c => { mapa[c.id] = !c.lectura; });
                  setElegidos(mapa);
                }}>Sin lecturas</button>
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
                <PasoComando key={c.id} c={c} elegido={elegidos[c.id]} {...pasoProps} />
              ))}
            </div>
          </section>

          {comparacion && (
            <section className="bloque">
              <h2>Comparación entre comandos</h2>
              <p className="leyenda">
                De {comparacion.a.n}. {comparacion.a.accion || comparacion.a.trama} a {comparacion.b.n}. {comparacion.b.accion || comparacion.b.trama}.
                Pasaron {huecoTexto(comparacion.segundos)}.
                Al primero {textoGas(comparacion.inicio)}. Al cierre del segundo {textoGas(comparacion.fin)}. Cambio {textoDelta(comparacion.delta)}.
              </p>
              <p className="leyenda">En ese tramo: {comparacion.acciones.join(" · ")}</p>
              <div className="lista">
                {comparacion.subidas.map(txt => <p className="leyenda" key={txt}>{txt}</p>)}
              </div>
            </section>
          )}

          <section className="bloque">
            <h2>Borrador de comandos</h2>
            <p className="leyenda">La selección queda como borrador del cambio: qué se accionó, cuánto tiempo hubo entre un comando y otro, y cómo se movieron los gases.</p>
            {!borrador && <p className="leyenda">Elige los comandos que forman el cambio.</p>}
            {borrador && (
              <>
                <p className="leyenda">{borrador.n} {borrador.n === 1 ? "comando" : "comandos"} · {huecoTexto(borrador.segundos)} entre el primero y el último · {textoDelta(borrador.delta)}</p>
                <div className="lista">
                  {borrador.acciones.map(item => <p className="leyenda" key={item.id}>{item.texto}</p>)}
                </div>
              </>
            )}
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
              <button className="primario" type="submit">Guardar borrador</button>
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
