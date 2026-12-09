import { connection } from "next/server";
import Envios from "@/components/envios/Envios";
import Bloque, { CuerpoBloque } from "@/components/layout/Bloque";
import Pagina from "@/components/layout/Pagina";
import Vacio from "@/components/ui/Vacio";
import { numero } from "@/lib/formato";
import { veredictoLargo } from "@/lib/rango";
import { usuarioActual } from "@/lib/auth";
import { obtenerEnvios } from "@/lib/datos";
import type { Veredicto } from "@/lib/tipos";

const ORDEN: Veredicto[] = ["ac", "wa", "tle", "re", "ce", "ie"];

export default async function EnviosPage() {
  // Siempre al momento: sin esto Next podría generar la página una vez al compilar.
  await connection();
  const usuario = await usuarioActual();
  const { problemas, intentos } = await obtenerEnvios(usuario?.id ?? null);

  const conteo = new Map<Veredicto, number>();
  for (const i of intentos) if (i.veredicto) conteo.set(i.veredicto, (conteo.get(i.veredicto) ?? 0) + 1);
  const total = [...conteo.values()].reduce((a, b) => a + b, 0);

  return (
    <Pagina
      activo="Envíos"
      migas={[{ texto: "Índice", href: "/" }, { texto: "Envíos" }]}
      lateral={
        <>
          <Bloque titulo="Tus veredictos" apagado nota={`${numero(total)} juzgados`}>
            {total === 0 ? (
              <Vacio compacto>Aquí aparece el resumen cuando tengas envíos juzgados.</Vacio>
            ) : (
              <CuerpoBloque>
                <ul className="resumen-veredictos">
                  {ORDEN.filter((v) => conteo.has(v)).map((v) => (
                    <li key={v}>
                      <span className={`veredicto veredicto--${v}`}>{veredictoLargo[v]}</span>
                      <span className="resumen-barra">
                        <span
                          className={`resumen-relleno resumen-relleno--${v}`}
                          style={{ width: `${((conteo.get(v) ?? 0) / total) * 100}%` }}
                        />
                      </span>
                      <span className="mono">{conteo.get(v)}</span>
                    </li>
                  ))}
                </ul>
              </CuerpoBloque>
            )}
          </Bloque>
          <Bloque titulo="Cómo se juzga" apagado>
            <CuerpoBloque>
              <p className="dim regla-hilo">
                Tu código se ejecuta contra los ejemplos y luego los casos ocultos, en orden, y se
                detiene en el primero que falla. Se ignoran los espacios al final de cada línea y las
                líneas vacías al final. El tiempo es el del caso más lento. C++ compila con{" "}
                <span className="mono">g++ -O2 -std=c++17</span>; Python es 3.11.
              </p>
            </CuerpoBloque>
          </Bloque>
        </>
      }
    >
      <Envios problemas={problemas} iniciales={intentos} sesion={usuario && { handle: usuario.handle }} />
    </Pagina>
  );
}
