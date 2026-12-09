import FormularioProblema from "@/components/juez/FormularioProblema";
import Bloque, { CuerpoBloque } from "@/components/layout/Bloque";
import Pagina from "@/components/layout/Pagina";
import { requerirUsuario } from "@/lib/auth";

export default async function NuevoProblemaPage() {
  await requerirUsuario("/problemas/nuevo");

  return (
    <Pagina
      activo="Problemas"
      migas={[
        { texto: "Índice", href: "/" },
        { texto: "Problemas", href: "/problemas" },
        { texto: "Nuevo problema" },
      ]}
      lateral={
        <Bloque titulo="Antes de publicar" apagado>
          <CuerpoBloque>
            <p className="dim regla-hilo">
              Las salidas esperadas no se escriben a mano: el juez corre tu solución oficial con
              cada entrada y las genera. Asegúrate de que la solución sea correcta y que termine
              dentro del límite de tiempo con la entrada más grande. Puedes poner hasta 20 ejemplos
              y entre 1 y 50 casos ocultos.
            </p>
          </CuerpoBloque>
        </Bloque>
      }
    >
      <Bloque titulo="Nuevo problema">
        <CuerpoBloque>
          <FormularioProblema />
        </CuerpoBloque>
      </Bloque>
    </Pagina>
  );
}
