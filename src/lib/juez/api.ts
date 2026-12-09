// Cliente HTTP del juez virtual. Ver docs/contrato-api-juez.md.
//
// Sólo corre en el servidor: lleva la API key y la clave de la cuenta, y el
// juez es HTTP sin TLS. `server-only` hace que el build falle si algún
// componente cliente lo importa.
//
// CodeUACh entra al juez con una única cuenta de servicio (JUEZ_CORREO /
// JUEZ_CLAVE): los visitantes no tienen sesión en el juez. El token se pide
// la primera vez que hace falta, se guarda en memoria y se renueva solo.
//
// Los tipos de aquí son los del juez tal cual (en inglés). La traducción a los
// tipos de la interfaz está en ./traducir.ts.

import "server-only";

export type LenguajeApi = "cpp" | "python";
export type EstadoProblemaApi = "preparing" | "ready" | "error";
export type VeredictoApi = "QUEUED" | "RUNNING" | "AC" | "WA" | "TLE" | "RE" | "CE" | "IE";

type LoginApi = { access_token: string; token_type: string; user: { id: number; email: string; created_at: string } };

export type ProblemaResumenApi = {
  id: number;
  name: string;
  languages: LenguajeApi[];
  status: EstadoProblemaApi;
  created_at: string;
};

export type ProblemaApi = ProblemaResumenApi & {
  description: string;
  constraints: string;
  examples: { input: string; output: string | null }[];
  time_limit_ms: number;
  memory_limit_mb: number;
  test_count: number;
  status_detail: string | null;
};

export type CrearProblemaApi = {
  name: string;
  description: string;
  examples: { input: string }[];
  constraints: string;
  languages: LenguajeApi[];
  solution_language: LenguajeApi;
  solution_code: string;
  test_inputs: string[];
  time_limit_ms: number;
  memory_limit_mb: number;
};

export type EnvioApi = {
  id: number;
  problem_id: number;
  user_id: number;
  language: LenguajeApi;
  verdict: VeredictoApi;
  passed_tests: number | null;
  total_tests: number | null;
  time_ms: number | null;
  detail: string | null;
  created_at: string;
  judged_at: string | null;
};

/** Un error que vino del juez, o de no poder hablar con él. `status` es el
 *  código HTTP (503 cuando ni siquiera hubo respuesta). */
export class ErrorJuez extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ErrorJuez";
  }

  /** El juez usa 401 tanto para la API key como para el token. El de la key
   *  la nombra en el mensaje; cualquier otro 401 es el JWT vencido o inválido. */
  get tokenInvalido() {
    return this.status === 401 && !/api key/i.test(this.message);
  }
}

const BASE = (process.env.JUEZ_URL ?? "http://146.83.216.168").replace(/\/+$/, "");

/** El juez responde {"detail": "..."} y, en los 422, una lista de errores de
 *  validación de Pydantic. Los dejamos en una sola línea legible. */
function mensajeDeError(cuerpo: unknown, status: number): string {
  const detail = (cuerpo as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((e: { loc?: (string | number)[]; msg?: string }) => {
        const campo = (e.loc ?? []).filter((p) => p !== "body").join(".");
        return campo ? `${campo}: ${e.msg}` : String(e.msg);
      })
      .join(" · ");
  }
  return `El juez respondió ${status}.`;
}

type Opciones = { metodo?: string; cuerpo?: unknown };

/** Un pedido HTTP al juez, sin lógica de sesión. */
async function pedir<T>(ruta: string, { metodo = "GET", cuerpo }: Opciones, token?: string): Promise<T> {
  const clave = process.env.JUEZ_API_KEY;
  if (!clave) {
    throw new ErrorJuez(500, "Falta JUEZ_API_KEY en .env.local: sin ella el juez rechaza todas las llamadas.");
  }

  const headers: Record<string, string> = { "X-API-Key": clave, Accept: "application/json" };
  if (cuerpo !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${BASE}${ruta}`, {
      method: metodo,
      headers,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ErrorJuez(503, "No se pudo contactar al juez. Puede estar caído o sin red.");
  }

  if (res.status === 204) return undefined as T;
  const datos: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ErrorJuez(res.status, mensajeDeError(datos, res.status));
  return datos as T;
}

// --- Sesión de la cuenta de servicio -------------------------------------------

/** El token dura 7 días; se renueva con un día de margen. */
const VIGENCIA_MS = 6 * 24 * 60 * 60 * 1000;

let sesion: { token: string; vence: number } | null = null;
/** Si varias llamadas necesitan token a la vez, comparten un solo login. */
let ingresando: Promise<string> | null = null;

async function iniciarSesion(): Promise<string> {
  const email = process.env.JUEZ_CORREO;
  const password = process.env.JUEZ_CLAVE;
  if (!email || !password) {
    throw new ErrorJuez(500, "Faltan JUEZ_CORREO y JUEZ_CLAVE en .env.local: son la cuenta con la que CodeUACh entra al juez.");
  }
  try {
    const r = await pedir<LoginApi>("/auth/login", { metodo: "POST", cuerpo: { email, password } });
    sesion = { token: r.access_token, vence: Date.now() + VIGENCIA_MS };
    return r.access_token;
  } catch (e) {
    if (e instanceof ErrorJuez && e.tokenInvalido) {
      throw new ErrorJuez(500, "El juez rechazó JUEZ_CORREO / JUEZ_CLAVE: revisa la cuenta en .env.local.");
    }
    throw e;
  }
}

async function token(): Promise<string> {
  if (sesion && Date.now() < sesion.vence) return sesion.token;
  if (!ingresando) ingresando = iniciarSesion().finally(() => (ingresando = null));
  return ingresando;
}

/** Un pedido autenticado. Si el juez rechaza el token (por ejemplo, porque se
 *  reinició y cambió su clave de firma), entra de nuevo y reintenta una vez.
 *  Reintentar es seguro: un 401 significa que el pedido no se ejecutó. */
async function llamar<T>(ruta: string, opciones: Opciones = {}): Promise<T> {
  try {
    return await pedir<T>(ruta, opciones, await token());
  } catch (e) {
    if (!(e instanceof ErrorJuez && e.tokenInvalido)) throw e;
    sesion = null;
    return pedir<T>(ruta, opciones, await token());
  }
}

// --- Problemas ----------------------------------------------------------------

export const listarProblemas = () => llamar<ProblemaResumenApi[]>("/problems");

export const verProblema = (id: number) => llamar<ProblemaApi>(`/problems/${id}`);

export const crearProblema = (datos: CrearProblemaApi) =>
  llamar<ProblemaApi>("/problems", { metodo: "POST", cuerpo: datos });

export const eliminarProblema = (id: number) => llamar<void>(`/problems/${id}`, { metodo: "DELETE" });

// --- Envíos -------------------------------------------------------------------

export const enviar = (problem_id: number, language: LenguajeApi, code: string) =>
  llamar<EnvioApi>("/submissions", { metodo: "POST", cuerpo: { problem_id, language, code } });

export const verEnvio = (id: number) => llamar<EnvioApi>(`/submissions/${id}`);

// GET /problems/{id}/submissions existe, pero no se usa: como todo CodeUACh
// entra con la misma cuenta, devolvería los envíos de todos sin decir de
// quién. El historial con autor sale de nuestra base (src/lib/sincronizar.ts).
