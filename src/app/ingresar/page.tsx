import { redirect } from "next/navigation";
import FormularioIngreso from "@/components/juez/FormularioIngreso";
import Bloque, { CuerpoBloque } from "@/components/layout/Bloque";
import Pagina from "@/components/layout/Pagina";
import { usuarioActual } from "@/lib/auth";

export default async function IngresarPage({ searchParams }: PageProps<"/ingresar">) {
  const { volver, registro } = await searchParams;
  const destino = typeof volver === "string" ? volver : "/problemas";

  // Quien ya tiene sesión no tiene nada que hacer aquí.
  if (await usuarioActual()) redirect(destino.startsWith("/") && !destino.startsWith("//") ? destino : "/problemas");

  return (
    <Pagina
      activo="Índice"
      migas={[{ texto: "Índice", href: "/" }, { texto: "Ingresar" }]}
      lateral={
        <Bloque titulo="Tu cuenta" apagado>
          <CuerpoBloque>
            <p className="dim regla-hilo">
              Con tu cuenta envías soluciones y creas problemas, y tus envíos quedan a tu nombre en
              el ranking. El nombre de usuario es el que ven los demás; el correo no se muestra.
            </p>
          </CuerpoBloque>
        </Bloque>
      }
    >
      <Bloque titulo="Ingresar a CodeUACh">
        <CuerpoBloque>
          <FormularioIngreso volver={destino} registroInicial={registro === "1"} />
        </CuerpoBloque>
      </Bloque>
    </Pagina>
  );
}
