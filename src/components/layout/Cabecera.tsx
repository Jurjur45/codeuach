import Link from "next/link";
import { salir } from "@/lib/acciones/sesion";
import { usuarioActual } from "@/lib/auth";

/** Los enlaces de la barra principal. Es configuración de la vista, no un dato. */
const NAV = [
  { texto: "Índice", href: "/" },
  { texto: "Problemas", href: "/problemas" },
  { texto: "Envíos", href: "/envios" },
  { texto: "Ranking", href: "/ranking" },
] as const;

export type SeccionActiva = (typeof NAV)[number]["texto"];

// La sesión es la de CodeUACh (Supabase Auth). Al juez se entra siempre con
// la cuenta de servicio, sea quien sea el que navega.
export default async function Cabecera({ activo }: { activo: SeccionActiva }) {
  const usuario = await usuarioActual();

  return (
    <>
      <div className="strip">
        <div className="wrap strip-in">
          <span>Universidad Austral de Chile · Valdivia</span>
          <span className="push" />
          {usuario ? (
            <form action={salir} className="strip-sesion">
              <span className="u" title={usuario.correo}>
                {usuario.handle}
              </span>
              <span aria-hidden="true">·</span>
              <button type="submit">Salir</button>
            </form>
          ) : (
            <>
              <Link href="/ingresar">Ingresar</Link>
              <Link href="/ingresar?registro=1">Crear cuenta</Link>
            </>
          )}
        </div>
      </div>

      <header className="masthead">
        <div className="wrap masthead-in">
          <Link className="logo" href="/">
            <span className="logo-mark">UACh</span>
            <span className="logo-text">
              <h1>CodeUACh</h1>
              <p>Juez automático de programación · prototipo académico</p>
            </span>
          </Link>
          <form className="search" action="/problemas" role="search">
            <input type="search" name="q" placeholder="Buscar problema…" aria-label="Buscar problema" />
            <button type="submit">Buscar</button>
          </form>
        </div>
      </header>

      <nav className="navbar">
        <div className="wrap navbar-in">
          {NAV.map(({ texto, href }) => (
            <Link key={texto} className={texto === activo ? "on" : undefined} href={href}>
              {texto}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
