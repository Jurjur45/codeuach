import Link from "next/link";
import { rango } from "@/lib/rango";

/**
 * El nombre de un usuario, teñido por su rango. El color sale de la paleta
 * secundaria del manual UACh, que asigna un color por facultad. Sin `href` es
 * texto: todavía no hay páginas de perfil a las que llevar.
 */
export default function Handle({
  usuario,
  rating,
  href,
}: {
  usuario: string;
  rating: number;
  href?: string;
}) {
  const clase = `u ${rango(rating).clase}`;
  return href ? (
    <Link className={clase} href={href}>
      {usuario}
    </Link>
  ) : (
    <span className={clase}>{usuario}</span>
  );
}
