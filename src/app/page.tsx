import Link from "next/link";
import Bloque, { CuerpoBloque } from "@/components/layout/Bloque";
import Pagina from "@/components/layout/Pagina";
import Leyenda from "@/components/indice/Leyenda";
import PanelUsuario from "@/components/indice/PanelUsuario";
import RankingGlobal from "@/components/indice/RankingGlobal";
import SeccionRamos from "@/components/indice/SeccionRamos";
import Estadisticas from "@/components/lateral/Estadisticas";
import PanelAviso from "@/components/lateral/PanelAviso";
import { usuarioActual } from "@/lib/auth";
import {
  obtenerAviso,
  obtenerCategorias,
  obtenerEstadisticas,
  obtenerPerfil,
  obtenerRanking,
} from "@/lib/datos";

/** Cuántos se muestran en la portada; el resto, en /ranking. */
const TOP = 10;

/** Lo que ve quien todavía no ingresó, en lugar del panel personal. */
function Bienvenida() {
  return (
    <Bloque titulo="Bienvenido a CodeUACh">
      <CuerpoBloque>
        <p className="enunciado">
          Resuelve problemas de programación, envía tu código en C++ o Python y el juez te dice al
          instante si está correcto. Cada problema resuelto suma a tu rating y te hace subir en el
          ranking.
        </p>
        <p className="bienvenida-acciones">
          <Link className="btn btn--chico" href="/ingresar?registro=1&volver=%2F">
            Crear cuenta
          </Link>
          <Link className="btn btn--ghost btn--chico" href="/ingresar?volver=%2F">
            Ingresar
          </Link>
          <Link href="/problemas">o mira los problemas →</Link>
        </p>
      </CuerpoBloque>
    </Bloque>
  );
}

export default async function Indice() {
  const usuario = await usuarioActual();
  const [perfil, categorias, top, stats, aviso] = await Promise.all([
    usuario ? obtenerPerfil(usuario) : null,
    obtenerCategorias(usuario?.id),
    obtenerRanking(usuario?.id, TOP),
    obtenerEstadisticas(),
    obtenerAviso(),
  ]);

  return (
    <Pagina
      activo="Índice"
      migas={[{ texto: "Índice", href: "/" }, { texto: perfil ? "Tu panel" : "Inicio" }]}
      lateral={
        <>
          <Estadisticas datos={stats} />
          <PanelAviso aviso={aviso} />
        </>
      }
    >
      {perfil ? <PanelUsuario perfil={perfil} /> : <Bienvenida />}
      <RankingGlobal top={top} total={stats.miembros} />
      {categorias.map((c) => (
        <SeccionRamos key={c.id} categoria={c} />
      ))}
      <Leyenda />
    </Pagina>
  );
}
