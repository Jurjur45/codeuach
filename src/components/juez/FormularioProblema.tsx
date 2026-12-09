"use client";

import { useState, useTransition } from "react";
import { crearProblema, type NuevoProblema } from "@/lib/acciones/juez";
import { nombreLenguaje } from "@/lib/rango";
import type { Lenguaje } from "@/lib/tipos";

// El formulario es controlado (todo en estado de React) en vez de un <form
// action>: React 19 vacía los campos no controlados después de una acción, y
// perder cincuenta casos de prueba por un error de validación sería cruel.

const TODOS: Lenguaje[] = ["cpp", "python"];

/** Una lista de entradas (ejemplos o casos ocultos), cada una en su textarea. */
function ListaEntradas({
  titulo,
  ayuda,
  valores,
  maximo,
  minimo,
  onChange,
}: {
  titulo: string;
  ayuda: string;
  valores: string[];
  maximo: number;
  minimo: number;
  onChange: (v: string[]) => void;
}) {
  return (
    <fieldset className="lista-entradas">
      <legend>
        {titulo} <span className="faint">({valores.length} de {maximo} como máximo)</span>
      </legend>
      <p className="dim form-ayuda">{ayuda}</p>
      {valores.map((v, i) => (
        <div className="lista-entradas-fila" key={i}>
          <span className="mono faint">{i + 1}</span>
          <textarea
            className="enviar-codigo enviar-codigo--chico"
            value={v}
            spellCheck={false}
            aria-label={`${titulo} ${i + 1}`}
            onChange={(e) => onChange(valores.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <button
            type="button"
            className="btn btn--ghost btn--chico"
            onClick={() => onChange(valores.filter((_, j) => j !== i))}
            disabled={valores.length <= minimo}
            aria-label={`Quitar ${titulo.toLowerCase()} ${i + 1}`}
          >
            Quitar
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn btn--ghost btn--chico"
        onClick={() => onChange([...valores, ""])}
        disabled={valores.length >= maximo}
      >
        + Agregar
      </button>
    </fieldset>
  );
}

export default function FormularioProblema() {
  const [nombre, setNombre] = useState("");
  const [enunciado, setEnunciado] = useState("");
  const [restricciones, setRestricciones] = useState("");
  const [lenguajes, setLenguajes] = useState<Lenguaje[]>(TODOS);
  const [lenguajeSolucion, setLenguajeSolucion] = useState<Lenguaje>("python");
  const [solucion, setSolucion] = useState("");
  const [ejemplos, setEjemplos] = useState<string[]>([""]);
  const [casos, setCasos] = useState<string[]>([""]);
  const [limiteTiempoMs, setLimiteTiempoMs] = useState(1000);
  const [limiteMemoriaMb, setLimiteMemoriaMb] = useState(256);
  const [error, setError] = useState<string | null>(null);
  const [creando, iniciar] = useTransition();

  function alternarLenguaje(l: Lenguaje) {
    const siguientes = lenguajes.includes(l) ? lenguajes.filter((x) => x !== l) : TODOS.filter((x) => x === l || lenguajes.includes(x));
    setLenguajes(siguientes);
    if (!siguientes.includes(lenguajeSolucion) && siguientes[0]) setLenguajeSolucion(siguientes[0]);
  }

  function crear(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const datos: NuevoProblema = {
      nombre,
      enunciado,
      restricciones,
      lenguajes,
      lenguajeSolucion,
      solucion,
      ejemplos,
      casos,
      limiteTiempoMs,
      limiteMemoriaMb,
    };
    iniciar(async () => {
      const r = await crearProblema(datos);
      // Si salió bien, la acción redirige a la página del problema.
      if (r && !r.ok) {
        setError(r.error);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  return (
    <form className="enviar form-problema" onSubmit={crear}>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <label>
        Nombre
        <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={255} required />
      </label>

      <label>
        Enunciado
        <textarea className="form-texto" value={enunciado} onChange={(e) => setEnunciado(e.target.value)} required />
      </label>

      <label>
        Restricciones <span className="faint">(opcional)</span>
        <textarea
          className="form-texto form-texto--chico"
          value={restricciones}
          onChange={(e) => setRestricciones(e.target.value)}
          placeholder="1 ≤ a, b ≤ 10^9"
        />
      </label>

      <div className="enviar-fila enviar-fila--tres">
        <fieldset className="form-checks">
          <legend>Lenguajes permitidos</legend>
          {TODOS.map((l) => (
            <label key={l}>
              <input type="checkbox" checked={lenguajes.includes(l)} onChange={() => alternarLenguaje(l)} />
              {nombreLenguaje[l]}
            </label>
          ))}
        </fieldset>
        <label>
          Tiempo límite (ms)
          <input
            type="number"
            min={100}
            max={10000}
            step={100}
            value={limiteTiempoMs}
            onChange={(e) => setLimiteTiempoMs(Number(e.target.value))}
          />
        </label>
        <label>
          Memoria (MB)
          <input
            type="number"
            min={16}
            max={1024}
            value={limiteMemoriaMb}
            onChange={(e) => setLimiteMemoriaMb(Number(e.target.value))}
          />
        </label>
      </div>

      <ListaEntradas
        titulo="Ejemplos"
        ayuda="Se muestran en el enunciado y también se juzgan. Escribe sólo la entrada: la salida la genera el juez."
        valores={ejemplos}
        minimo={0}
        maximo={20}
        onChange={setEjemplos}
      />

      <ListaEntradas
        titulo="Casos ocultos"
        ayuda="Nadie los ve. Incluye casos borde y entradas grandes para probar el límite de tiempo."
        valores={casos}
        minimo={1}
        maximo={50}
        onChange={setCasos}
      />

      <fieldset className="lista-entradas">
        <legend>Solución oficial</legend>
        <p className="dim form-ayuda">
          El juez la ejecuta con cada entrada para generar las salidas esperadas. Si no compila o
          falla, el problema queda en error. Nunca se muestra a los estudiantes.
        </p>
        <label>
          Lenguaje de la solución
          <select value={lenguajeSolucion} onChange={(e) => setLenguajeSolucion(e.target.value as Lenguaje)}>
            {lenguajes.map((l) => (
              <option key={l} value={l}>
                {nombreLenguaje[l]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Código
          <textarea
            className="enviar-codigo"
            value={solucion}
            onChange={(e) => setSolucion(e.target.value)}
            spellCheck={false}
            required
          />
        </label>
      </fieldset>

      <div className="enviar-pie">
        <button className="btn enviar-btn" type="submit" disabled={creando || lenguajes.length === 0}>
          {creando ? "Creando…" : "Crear problema"}
        </button>
      </div>
    </form>
  );
}
