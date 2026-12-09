"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import Bloque, { CuerpoBloque } from "@/components/layout/Bloque";
import Vacio from "@/components/ui/Vacio";
import { enviarSolucion } from "@/lib/acciones/juez";
import { fecha } from "@/lib/formato";
import { nombreLenguaje, veredictoLargo } from "@/lib/rango";
import type { Intento, Lenguaje, ProblemaResumen } from "@/lib/tipos";

// El formulario de envío y la tabla de intentos, contra el juez real.
//
// La tabla muestra sólo los envíos de quien tiene la sesión: el servidor no
// manda los de nadie más.
//
// Enviar llama a una Server Action, que le pasa el código al juez. El juicio es
// asíncrono: mientras un intento esté en cola o juzgándose, se consulta
// /api/envios/{id} cada segundo hasta que tenga veredicto.

type ProblemaDeLaLista = Pick<ProblemaResumen, "id" | "nombre" | "lenguajes" | "estado">;

/** Cuántas veces se consulta antes de rendirse (~2 minutos). */
const MAX_CONSULTAS = 120;

const PLANTILLAS: Record<Lenguaje, string> = {
  cpp: "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // tu solución\n}",
  python: "# tu solución\na, b = map(int, input().split())\nprint(a + b)",
};

function Veredicto({ intento }: { intento: Intento }) {
  if (intento.estado === "cola") return <span className="juzgando">En cola…</span>;
  if (intento.estado === "juzgando") return <span className="juzgando">Juzgando…</span>;

  const v = intento.veredicto ?? "ie";
  return (
    <>
      <span className={`veredicto veredicto--${v}`}>{veredictoLargo[v]}</span>
      {intento.detalle && v === "ce" && (
        <details className="envio-log">
          <summary>ver log del compilador</summary>
          <pre className="code">{intento.detalle}</pre>
        </details>
      )}
      {intento.detalle && v !== "ce" && v !== "ac" && <span className="envio-detalle">{intento.detalle}</span>}
    </>
  );
}

export default function Envios({
  problemas,
  iniciales,
  sesion,
  unProblema = false,
}: {
  /** Para los nombres de la tabla; el selector sólo ofrece los que están listos. */
  problemas: ProblemaDeLaLista[];
  /** Los envíos propios; vacío si no hay sesión. */
  iniciales: Intento[];
  /** Quién está navegando. Sin sesión se puede mirar, pero no enviar. */
  sesion: { handle: string } | null;
  /** En la página de un problema: sin selector ni columna de problema. */
  unProblema?: boolean;
}) {
  const router = useRouter();
  const ruta = usePathname();
  const enviables = problemas.filter((p) => p.estado === "listo");
  const [intentos, setIntentos] = useState(iniciales);
  const [problemaId, setProblemaId] = useState(enviables[0]?.id ?? 0);
  const problema = enviables.find((p) => p.id === problemaId);
  const [lenguaje, setLenguaje] = useState<Lenguaje>(problema?.lenguajes[0] ?? "cpp");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState<number | null>(null);
  const [enviando, iniciarEnvio] = useTransition();
  const tabla = useRef<HTMLDivElement>(null);

  const nombres = new Map(problemas.map((p) => [p.id, p.nombre]));

  // --- Consulta del veredicto -------------------------------------------------
  const pendientes = intentos
    .filter((i) => i.estado !== "listo")
    .map((i) => i.id)
    .join(",");

  useEffect(() => {
    if (!pendientes) return;
    const ids = pendientes.split(",").map(Number);
    let vivo = true;
    let consultas = 0;
    let timer: number;

    async function consultar() {
      consultas++;
      const respuestas = await Promise.all(
        ids.map(async (id) => {
          try {
            const r = await fetch(`/api/envios/${id}`, { cache: "no-store" });
            return r.ok ? ((await r.json()) as Intento) : null;
          } catch {
            return null; // un corte de red pasajero: se reintenta en la próxima vuelta
          }
        }),
      );
      if (!vivo) return;

      const frescos = respuestas.filter((r): r is Intento => r !== null);
      // El juez no sabe quién envió ni cómo se llama el problema: eso se conserva.
      setIntentos((xs) =>
        xs.map((x) => {
          const f = frescos.find((y) => y.id === x.id);
          return f ? { ...f, usuario: x.usuario, problema: x.problema } : x;
        }),
      );
      // Con un veredicto nuevo cambian los datos del servidor (la barra lateral).
      if (frescos.some((f) => f.estado === "listo")) router.refresh();

      if (consultas >= MAX_CONSULTAS) {
        setAviso("El juez está tardando más de lo normal. Recarga la página en un rato para ver el veredicto.");
        return;
      }
      timer = window.setTimeout(consultar, 1000);
    }

    timer = window.setTimeout(consultar, 1000);
    return () => {
      vivo = false;
      clearTimeout(timer);
    };
  }, [pendientes, router]);

  // --- Formulario ---------------------------------------------------------------
  function elegirProblema(id: number) {
    setProblemaId(id);
    const p = enviables.find((x) => x.id === id);
    if (p && !p.lenguajes.includes(lenguaje)) setLenguaje(p.lenguajes[0]);
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!problema) return;
    setError(null);
    setAviso(null);
    iniciarEnvio(async () => {
      const r = await enviarSolucion(problema.id, lenguaje, codigo);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setIntentos((xs) => [r.valor, ...xs]);
      setNuevo(r.valor.id);
      tabla.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  return (
    <>
      <Bloque titulo="Enviar solución">
        {!sesion ? (
          <Vacio>
            <Link href={`/ingresar?volver=${encodeURIComponent(ruta)}`}>Ingresa</Link> o{" "}
            <Link href={`/ingresar?registro=1&volver=${encodeURIComponent(ruta)}`}>crea una cuenta</Link> para
            enviar soluciones.
          </Vacio>
        ) : enviables.length === 0 ? (
          <Vacio>
            No hay problemas listos para recibir envíos. <Link href="/problemas/nuevo">Crea uno</Link>.
          </Vacio>
        ) : (
          <CuerpoBloque>
            <form className="enviar" onSubmit={enviar}>
              <div className={unProblema ? "enviar-fila enviar-fila--sola" : "enviar-fila"}>
                {!unProblema && (
                  <label>
                    Problema
                    <select value={problemaId} onChange={(e) => elegirProblema(Number(e.target.value))}>
                      {enviables.map((p) => (
                        <option key={p.id} value={p.id}>{`#${p.id} · ${p.nombre}`}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Lenguaje
                  <select value={lenguaje} onChange={(e) => setLenguaje(e.target.value as Lenguaje)}>
                    {(problema?.lenguajes ?? []).map((l) => (
                      <option key={l} value={l}>
                        {nombreLenguaje[l]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label>
                Código fuente
                <textarea
                  className="enviar-codigo"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  spellCheck={false}
                  placeholder={PLANTILLAS[lenguaje]}
                  required
                />
              </label>

              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}

              <div className="enviar-pie">
                <button className="btn enviar-btn" type="submit" disabled={enviando || !codigo.trim()}>
                  {enviando ? "Enviando…" : "Enviar"}
                </button>
              </div>
            </form>
          </CuerpoBloque>
        )}
      </Bloque>

      <div ref={tabla}>
        <Bloque titulo={unProblema ? "Tus intentos" : "Tus envíos"} nota={`${intentos.length} en total`}>
          {aviso && (
            <p className="form-aviso" role="status">
              {aviso}
            </p>
          )}
          {intentos.length === 0 ? (
            <Vacio>
              {!sesion
                ? `Ingresa para ver tus ${unProblema ? "intentos" : "envíos"}.`
                : `Todavía no has enviado nada${unProblema ? " a este problema" : ""}.`}
            </Vacio>
          ) : (
            <div className="envios-scroll">
              <table className="envios">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Cuándo</th>
                    {!unProblema && <th>Problema</th>}
                    <th>Lenguaje</th>
                    <th>Veredicto</th>
                    <th className="num">Casos</th>
                    <th className="num">Tiempo</th>
                  </tr>
                </thead>
                <tbody>
                  {intentos.map((i) => {
                    const listo = i.estado === "listo";
                    return (
                      <tr key={i.id} className={i.id === nuevo ? "envio-nuevo" : undefined}>
                        <td className="mono faint">{i.id}</td>
                        <td className="dim nowrap">{fecha(i.enviadoEn)}</td>
                        {!unProblema && (
                          <td>
                            <Link href={`/problemas/${i.problemaId}`}>
                              {i.problema ?? nombres.get(i.problemaId) ?? `#${i.problemaId}`}
                            </Link>
                          </td>
                        )}
                        <td className="dim nowrap">{nombreLenguaje[i.lenguaje] ?? i.lenguaje}</td>
                        <td>
                          <Veredicto intento={i} />
                        </td>
                        <td className="num">
                          {listo && i.casosTotales !== null ? `${i.casosOk ?? 0}/${i.casosTotales}` : "—"}
                        </td>
                        <td className="num">{listo && i.tiempoMs !== null ? `${i.tiempoMs} ms` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Bloque>
      </div>
    </>
  );
}
