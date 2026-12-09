import Link from "next/link";
import { connection } from "next/server";
import Bloque, { CuerpoBloque } from "@/components/layout/Bloque";
import Pagina from "@/components/layout/Pagina";
import EstadoProblema from "@/components/juez/EstadoProblema";
import RefrescoAutomatico from "@/components/juez/RefrescoAutomatico";
import Vacio from "@/components/ui/Vacio";
import { obtenerProblemas } from "@/lib/datos";
import { fecha } from "@/lib/formato";
import { nombreLenguaje } from "@/lib/rango";

/** Sin tildes ni mayúsculas, para que «matriz» encuentre «Matríz». */
const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export default async function ProblemasPage({ searchParams }: PageProps<"/problemas">) {
  // Siempre al momento: sin esto Next podría generar la lista una vez al compilar.
  await connection();
  const { q } = await searchParams;
  const busqueda = typeof q === "string" ? q.trim() : "";

  const todos = await obtenerProblemas();
  const problemas = busqueda ? todos.filter((p) => normalizar(p.nombre).includes(normalizar(busqueda))) : todos;
  const preparando = problemas.some((p) => p.estado === "preparando");

  return (
    <Pagina
      activo="Problemas"
      migas={[{ texto: "Índice", href: "/" }, { texto: "Problemas" }]}
      lateral={
        <Bloque titulo="Cómo funciona" apagado>
          <CuerpoBloque>
            <p className="dim regla-hilo">
              Quien crea un problema escribe el enunciado, las entradas de prueba y una solución
              oficial. El juez corre esa solución para generar las salidas esperadas; por eso un
              problema nuevo pasa unos segundos «preparando» antes de aceptar envíos.
            </p>
          </CuerpoBloque>
        </Bloque>
      }
    >
      {preparando && <RefrescoAutomatico />}
      <Bloque
        titulo={busqueda ? `Problemas con «${busqueda}»` : "Problemas del juez"}
        nota={busqueda ? `${problemas.length} de ${todos.length}` : `${problemas.length} publicados`}
        accion={<Link href="/problemas/nuevo">+ Nuevo problema</Link>}
      >
        {problemas.length === 0 ? (
          busqueda ? (
            <Vacio>
              Ningún problema se llama así. <Link href="/problemas">Ver todos</Link>.
            </Vacio>
          ) : (
            <Vacio>
              Todavía no hay problemas. <Link href="/problemas/nuevo">Crea el primero</Link>.
            </Vacio>
          )
        ) : (
          <div className="envios-scroll">
            <table className="envios">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Nombre</th>
                  <th>Lenguajes</th>
                  <th>Estado</th>
                  <th>Publicado</th>
                </tr>
              </thead>
              <tbody>
                {problemas.map((p) => (
                  <tr key={p.id}>
                    <td className="mono faint">{p.id}</td>
                    <td>
                      <Link href={`/problemas/${p.id}`}>{p.nombre}</Link>
                    </td>
                    <td className="dim nowrap">{p.lenguajes.map((l) => nombreLenguaje[l] ?? l).join(", ")}</td>
                    <td>
                      <EstadoProblema estado={p.estado} />
                    </td>
                    <td className="dim nowrap">{fecha(p.creadoEn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloque>
    </Pagina>
  );
}
