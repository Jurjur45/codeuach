// Contrato de datos de la interfaz. Son los tipos que las pantallas esperan
// recibir; de dónde salgan es problema de src/lib/datos.ts.
//
// Se corresponden con los modelos de prisma/schema.prisma, pero no son lo
// mismo: aquí sólo está lo que la vista necesita mostrar, ya resuelto y
// aplanado. La capa de datos es la que traduce de uno al otro.

export type Estado = "resuelto" | "intentado" | "nuevo";

/** `mle` sólo aparece en los datos de ejemplo: el juez real informa la memoria
 *  excedida como `re`. `ie` es un error del juez, no del estudiante. */
export type Veredicto = "ac" | "wa" | "tle" | "mle" | "ce" | "re" | "ie";

/** Una fila del índice: un ramo, o una sección de la comunidad. */
export type Fila = {
  slug: string;
  titulo: string;
  /** A dónde lleva el título. Sin enlace mientras la página no exista. */
  href?: string;
  desc: string;
  etiquetas?: string[];
  problemas: number;
  envios: number;
  /** Nulo cuando todavía no hay ningún envío. */
  ultimo: { que: string; href: string; quien: string; rating: number; cuando: string } | null;
  icono: "nuevo" | "listo" | "normal";
};

/** Una sección del índice. El título es parte de la estructura de la portada;
 *  las filas son datos. */
export type Categoria = {
  id: string;
  titulo: string;
  nota?: string;
  /** Qué decir cuando no hay ninguna fila. */
  vacio: string;
  filas: Fila[];
};

export type Problema = {
  id: string;
  nombre: string;
  tema: string;
  rating: number;
  resueltos: number;
  estado: Estado;
};

export type TopUsuario = {
  puesto: number;
  usuario: string;
  carrera: string;
  rating: number;
  resueltos: number;
  /** Cambio de rating de la última semana. */
  delta: number;
  yo?: boolean;
};

export type UsuarioEnLinea = {
  usuario: string;
  rating: number;
};

export type Estadisticas = {
  enviosTotales: number;
  problemasPublicados: number;
  miembros: number;
  /** Con actividad en los últimos 15 minutos. */
  conectados: number;
  miembroMasReciente: { handle: string; rating: number } | null;
};

export type Aviso = {
  id: string;
  cuerpo: string;
};

export type Caso = {
  n: number;
  desc: string;
  ms: number;
  veredicto: Veredicto;
};

export type Autor = {
  handle: string;
  rating: number;
  rol: string;
  mensajes: number;
  desde: string;
};

export type Mensaje = {
  id: string;
  numero: number;
  autor: Autor;
  cuando: string;
  cuerpo: string;
  /** El enunciado va fijado arriba del hilo. */
  fijado?: boolean;
  cita?: { de: string; texto: string };
  envio?: {
    veredicto: Veredicto;
    lenguaje: string;
    archivo: string;
    codigo: string;
    casos: Caso[];
    resumen: string;
  };
};

export type Hilo = {
  titulo: string;
  limites: string;
  ramo: { codigo: string; nombre: string } | null;
  mensajes: Mensaje[];
  totalMensajes: number;
  pagina: number;
  totalPaginas: number;
};

export type EstadoEnProblema = {
  veredicto: Veredicto | null;
  intentos: number;
  mejorTiempoMs: number | null;
  /** Se omite donde no hay puntaje, como en los problemas del juez. */
  puntaje?: number;
};

export type ProblemaDelSet = {
  letra: string;
  nombre: string;
  veredicto: Veredicto | null;
};

/** El usuario con la sesión abierta y su resumen, para la portada. */
export type PerfilUsuario = {
  handle: string;
  /** Nula mientras no la haya elegido. */
  carrera: string | null;
  rating: number;
  /** Puesto en el ranking general y de cuántos. */
  puesto: number;
  totalUsuarios: number;
  resueltos: number;
  intentados: number;
  envios: number;
  /** Porcentaje de envíos aceptados. */
  aceptacion: number;
  /** Días seguidos (hora de Chile) con al menos un problema resuelto. */
  racha: number;
  /** Si ya resolvió algo hoy. Si no, la racha se corta a la medianoche. */
  rachaHoy: boolean;
  ultimosResueltos: { nombre: string; ramo: string; cuando: string }[];
  /** Cambio de rating en los últimos 7 días. */
  deltaSemana: number;
  /** Rating al cierre de cada una de las últimas semanas, de la más antigua a hoy. */
  historial: number[];
  /** Quien está justo arriba en el ranking (o, si se es el #1, quien viene detrás). */
  rival: { handle: string; rating: number; puesto: number } | null;
};

// ---------------------------------------------------------------------------
// Juez virtual (datos reales, ver src/lib/juez)
// ---------------------------------------------------------------------------

export type Lenguaje = "cpp" | "python";

/** Un problema recién creado queda `preparando` mientras el juez corre la
 *  solución oficial para generar las salidas; si falla, queda en `error`. */
export type EstadoProblema = "preparando" | "listo" | "error";

export type ProblemaResumen = {
  id: number;
  nombre: string;
  lenguajes: Lenguaje[];
  estado: EstadoProblema;
  creadoEn: string;
};

export type ProblemaDetalle = ProblemaResumen & {
  enunciado: string;
  restricciones: string;
  ejemplos: { entrada: string; salida: string | null }[];
  limiteTiempoMs: number;
  limiteMemoriaMb: number;
  /** Ejemplos más casos ocultos. */
  totalCasos: number;
  /** Por qué quedó en `error`. */
  detalleEstado: string | null;
};

/** Un envío al juez. Mientras `estado` no sea `listo`, `veredicto` es nulo.
 *  `id` y `problemaId` son los ids del juez. */
export type Intento = {
  id: number;
  problemaId: number;
  /** El título del problema, cuando se conoce. */
  problema: string | null;
  /** Quién lo envió. Nulo si sólo sabemos lo que dice el juez. */
  usuario: { handle: string; rating: number } | null;
  lenguaje: Lenguaje;
  estado: "cola" | "juzgando" | "listo";
  veredicto: Veredicto | null;
  casosOk: number | null;
  casosTotales: number | null;
  tiempoMs: number | null;
  /** El motivo del fallo; en un error de compilación, el log del compilador. */
  detalle: string | null;
  enviadoEn: string;
};
