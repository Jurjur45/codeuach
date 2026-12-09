import Bloque, { CuerpoBloque } from "@/components/layout/Bloque";
import Pagina from "@/components/layout/Pagina";
import RankingGlobal from "@/components/indice/RankingGlobal";
import { usuarioActual } from "@/lib/auth";
import { obtenerRanking } from "@/lib/datos";
import { CORTES } from "@/lib/rango";

export default async function RankingPage() {
  const usuario = await usuarioActual();
  const ranking = await obtenerRanking(usuario?.id);

  return (
    <Pagina
      activo="Ranking"
      migas={[{ texto: "Índice", href: "/" }, { texto: "Ranking" }]}
      lateral={
        <Bloque titulo="Rangos" apagado>
          <CuerpoBloque>
            <dl className="statlist">
              {CORTES.map((c) => (
                <div key={c.nombre} style={{ display: "contents" }}>
                  <dt>{c.nombre}</dt>
                  <dd>{c.desde}+</dd>
                </div>
              ))}
            </dl>
            <p className="faint nota-sesion">
              Todos empiezan con 800 de rating. A igual rating, va primero quien resolvió más
              problemas.
            </p>
          </CuerpoBloque>
        </Bloque>
      }
    >
      <RankingGlobal top={ranking} total={ranking.length} completo />
    </Pagina>
  );
}
