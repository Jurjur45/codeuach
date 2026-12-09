/** Miles con punto, como se escribe en Chile. */
export const numero = (n: number) => n.toLocaleString("es-CL");

/** Un contador que todavía no tiene valor se muestra como raya, no como cero. */
export const oRaya = (n: number) => (n ? numero(n) : "—");

// La zona horaria va fija para que el servidor y el navegador escriban la
// misma fecha; si no, React se queja de que el HTML no coincide al hidratar.
const formatoFecha = new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Una fecha ISO del juez (UTC) en hora de Chile: «7 nov, 14:32». */
export const fecha = (iso: string) => formatoFecha.format(new Date(iso));

/** «hace 12 min», «ayer», «hace 3 días»… Sólo para el servidor: en el
 *  navegador daría otro texto al hidratar si pasó un minuto. */
export function haceCuanto(d: Date): string {
  const min = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const dias = Math.floor(h / 24);
  if (dias === 1) return "ayer";
  if (dias < 30) return `hace ${dias} días`;
  return fecha(d.toISOString());
}

const formatoDia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" });

/** El día en Chile como «2026-11-08», para agrupar actividad por día. */
export const diaEnChile = (d: Date) => formatoDia.format(d);
