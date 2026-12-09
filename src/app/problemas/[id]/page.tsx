import { notFound } from "next/navigation";
import Envios from "@/components/envios/Envios";
import BotonEliminar from "@/components/juez/BotonEliminar";
import EstadoProblema from "@/components/juez/EstadoProblema";
import RefrescoAutomatico from "@/components/juez/RefrescoAutomatico";
import Bloque, { CuerpoBloque } from "@/components/layout/Bloque";
import Pagina from "@/components/layout/Pagina";
import TuEstado from "@/components/lateral/TuEstado";
import { usuarioActual } from "@/lib/auth";
import { obtenerAutorProblema, obtenerIntentos, obtenerProblema, resumirIntentos } from "@/lib/datos";
import { fecha } from "@/lib/formato";
import { nombreLenguaje } from "@/lib/rango";

export default async function ProblemaPage({ params }: PageProps<"/problemas/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const usuario = await usuarioActual();
  const [problema, mios, autorId] = await Promise.all([
    obtenerProblema(id),
    // Cada uno ve sólo sus propios intentos; sin sesión, ninguno.
    usuario ? obtenerIntentos(id, usuario.id) : Promise.resolve([]),
    obtenerAutorProblema(id),
  ]);
  if (!problema) notFound();

  const segundos = problema.limiteTiempoMs / 1000;
  // La misma regla que aplica eliminarProblema en el servidor.
  const puedeEliminar = !!usuario && (!autorId || autorId === usuario.id || usuario.rol === "ADMIN");

  return (
    <Pagina
      activo="Problemas"
      migas={[
        { texto: "Índice", href: "/" },
        { texto: "Problemas", href: "/problemas" },
        { texto: problema.nombre },
      ]}
      lateral={
        <>
          {usuario && <TuEstado estado={resumirIntentos(mios)} />}
          <Bloque titulo="Datos del problema" apagado>
            <CuerpoBloque>
              <dl className="statlist">
                <dt>Estado</dt>
                <dd>
                  <EstadoProblema estado={problema.estado} />
                </dd>
                <dt>Tiempo límite</dt>
                <dd>{segundos} s</dd>
                <dt>Memoria</dt>
                <dd>{problema.limiteMemoriaMb} MB</dd>
                <dt>Casos de prueba</dt>
                <dd>{problema.totalCasos}</dd>
                <dt>Lenguajes</dt>
                <dd>{problema.lenguajes.map((l) => nombreLenguaje[l] ?? l).join(", ")}</dd>
                <dt>Publicado</dt>
                <dd>{fecha(problema.creadoEn)}</dd>
              </dl>
            </CuerpoBloque>
          </Bloque>
          {puedeEliminar && (
            <Bloque titulo="Administrar" apagado>
              <CuerpoBloque>
                <BotonEliminar problemaId={problema.id} nombre={problema.nombre} />
              </CuerpoBloque>
            </Bloque>
          )}
        </>
      }
    >
      <Bloque titulo={problema.nombre} nota={`${segundos} s · ${problema.limiteMemoriaMb} MB`}>
        <CuerpoBloque>
          <div className="enunciado-juez">
            <p className="enunciado">{problema.enunciado}</p>

            {problema.restricciones && (
              <>
                <h3>Restricciones</h3>
                <p className="enunciado">{problema.restricciones}</p>
              </>
            )}

            {problema.ejemplos.length > 0 && (
              <>
                <h3>Ejemplos</h3>
                {problema.ejemplos.map((e, n) => (
                  <div className="ejemplo" key={n}>
                    <div>
                      <div className="code-bar">Entrada {n + 1}</div>
                      <pre className="code">{e.entrada}</pre>
                    </div>
                    <div>
                      <div className="code-bar">Salida {n + 1}</div>
                      <pre className="code">{e.salida ?? "(se genera cuando el problema esté listo)"}</pre>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </CuerpoBloque>
      </Bloque>

      {problema.estado === "preparando" && (
        <Bloque titulo="Preparando el problema" apagado>
          <RefrescoAutomatico />
          <CuerpoBloque>
            <p className="juzgando">
              El juez está corriendo la solución oficial para generar las salidas esperadas. Esta
              página se actualiza sola en cuanto termine.
            </p>
          </CuerpoBloque>
        </Bloque>
      )}

      {problema.estado === "error" && (
        <Bloque titulo="El problema no se pudo preparar" apagado>
          <CuerpoBloque>
            <p className="form-error">
              La solución oficial no compiló o falló con alguna entrada, así que este problema no
              acepta envíos. Elimínalo y créalo de nuevo con la solución corregida.
            </p>
            {problema.detalleEstado && <pre className="code">{problema.detalleEstado}</pre>}
          </CuerpoBloque>
        </Bloque>
      )}

      {problema.estado === "listo" && (
        <Envios problemas={[problema]} iniciales={mios} sesion={usuario && { handle: usuario.handle }} unProblema />
      )}
    </Pagina>
  );
}
