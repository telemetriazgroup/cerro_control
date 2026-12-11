import { useEffect, useRef, useState } from "react";
import { jget, jpost } from "./api.js";

export default function Madurador({ onAviso }) {
  const [lineas, setLineas] = useState([]);
  const [enlaces, setEnlaces] = useState({ termoking: "", datos: "" });
  const [form, setForm] = useState({ termoking: "", datos: "" });
  const [tcp, setTcp] = useState(9980);
  const [ultimo, setUltimo] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const caja = useRef(null);
  const seguir = useRef(true);
  const propio = useRef(false);
  const desdeRef = useRef(0);

  useEffect(() => {
    let vivo = true;
    async function tick() {
      try {
        const data = await jget("/madurador?desde=" + desdeRef.current);
        if (!vivo) return;
        if (typeof data.siguiente === "number") desdeRef.current = data.siguiente;
        if (data.lineas?.length) {
          setLineas(prev => prev.concat(data.lineas).slice(-200));
        }
        if (data.enlaces) {
          setEnlaces(data.enlaces);
          setForm(prev => (prev.termoking || prev.datos ? prev : { ...data.enlaces }));
        }
        if (typeof data.tcp === "number") setTcp(data.tcp);
        if (data.ultimo) setUltimo(data.ultimo);
      } catch (e) {
        if (vivo && e.message) onAviso(e.message, true);
      }
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => { vivo = false; clearInterval(id); };
  }, []);

  useEffect(() => {
    const el = caja.current;
    if (!el || !seguir.current) return;
    let vivo = true;
    propio.current = true;
    const bajar = () => {
      if (vivo && caja.current) caja.current.scrollTop = caja.current.scrollHeight;
    };
    bajar();
    const marco = requestAnimationFrame(() => {
      bajar();
      requestAnimationFrame(() => { if (vivo) propio.current = false; });
    });
    return () => { vivo = false; cancelAnimationFrame(marco); };
  }, [lineas.length, lineas[lineas.length - 1]?.n]);

  function alDesplazar() {
    if (propio.current) return;
    const el = caja.current;
    if (!el) return;
    seguir.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  }

  async function guardar(ev) {
    ev.preventDefault();
    setGuardando(true);
    try {
      const data = await jpost("/madurador/enlaces", {
        termoking: form.termoking.trim(),
        datos: form.datos.trim(),
      });
      setEnlaces(data.enlaces || form);
      setForm(data.enlaces || form);
      onAviso("Enlaces del madurador guardados. Los próximos envíos usan estas URLs.");
    } catch (e) {
      onAviso(e.message, true);
    } finally {
      setGuardando(false);
    }
  }

  const ultima = lineas.length ? lineas[lineas.length - 1] : null;

  return (
    <section className="bloque">
      <h2>Madurador</h2>
      <p className="leyenda">
        Canal TCP {tcp}: recibe JSON de equipos, lo publica en los dos enlaces y devuelve al socket
        la respuesta del primero. Independiente del Serial del controlador (9985).
      </p>

      <h3 className="kicker">Enlaces</h3>
      <p className="leyenda">
        Activos ahora: {enlaces.termoking || "—"} y {enlaces.datos || "—"}.
        {ultimo ? ` Último envío ${ultimo.cuando || ""} · TermoKing ${ultimo.termoking ? "ok" : "falló"} · Datos ${ultimo.datos ? "ok" : "falló"}.` : " Todavía no hay envíos en esta sesión."}
      </p>
      <form className="rango" onSubmit={guardar}>
        <label style={{ flex: "1 1 280px" }}>TermoKing
          <input
            value={form.termoking}
            onChange={e => setForm({ ...form, termoking: e.target.value })}
            placeholder="http://…/TermoKing/"
            required
          />
        </label>
        <label style={{ flex: "1 1 280px" }}>Datos
          <input
            value={form.datos}
            onChange={e => setForm({ ...form, datos: e.target.value })}
            placeholder="http://…/Datos/"
            required
          />
        </label>
        <button className="primario" type="submit" disabled={guardando}>
          {guardando ? "Guardando…" : "Guardar enlaces"}
        </button>
      </form>

      <h3 className="kicker" style={{ marginTop: 18 }}>Línea</h3>
      <p className="leyenda">
        {ultima
          ? "Última: " + (ultima.hora || "") + "  [" + (ultima.flujo || "") + "]  " + (ultima.texto || "")
          : "Esperando la primera trama en el puerto " + tcp + "."}
        {" "}· últimas {lineas.length} de 200.
      </p>
      <div className="log mono" ref={caja} onScroll={alDesplazar}>
        {lineas.length ? lineas.map(l => (
          <div key={l.n}>
            {(l.hora || "") + "  " + (l.ip ? l.ip + "  " : "") + "[" + (l.flujo || "") + "]  " + (l.texto || "")}
          </div>
        )) : "Esperando tramas del madurador."}
      </div>
    </section>
  );
}
