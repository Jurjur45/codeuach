# Integración con el juez virtual

CodeUACh no juzga código por su cuenta: usa el juez virtual (Di-Judge) que corre
en `http://146.83.216.168`. La documentación interactiva del juez está en
[`/docs`](http://146.83.216.168/docs).

## Cómo está conectado

```
Navegador ──► Next.js (servidor) ──► Juez virtual
                                     · X-API-Key
                                     · Authorization: Bearer <jwt de la cuenta de servicio>
```

**El navegador nunca habla con el juez.** El juez es HTTP sin TLS y pide una API
key: si el navegador lo llamara directo, la clave quedaría a la vista de
cualquiera. Todo pasa por el servidor de Next.js.

**Una sola cuenta en el juez.** Por ahora el juez tiene un único super usuario
y CodeUACh entra con él. El servidor hace `POST /auth/login` la primera vez que
necesita un token, lo guarda en memoria y lo renueva solo (al día 6 de los 7
que dura, o si el juez lo rechaza).

Las personas inician sesión en **CodeUACh** (Supabase Auth), no en el juez.
Como para el juez todos los envíos son de la misma cuenta, cada envío se guarda
en nuestra tabla `envios` con su autor en el mismo momento en que se manda, y
las listas de envíos salen de ahí, no del juez. Cuando el juez da el veredicto
se copia a la base: lo hace la ruta que consulta el navegador y, si la pestaña
se cerró antes, la próxima carga de cualquier lista de envíos.

| Archivo | Qué hace |
|---|---|
| [`src/lib/juez/api.ts`](../src/lib/juez/api.ts) | Cliente HTTP del juez y sesión de la cuenta de servicio. Único lugar que conoce la URL, la key, la cuenta y los formatos del juez. |
| [`src/lib/juez/traducir.ts`](../src/lib/juez/traducir.ts) | Pasa del formato del juez (inglés) a los tipos de la interfaz (`src/lib/tipos.ts`). |
| [`src/lib/datos.ts`](../src/lib/datos.ts) | Lecturas para las páginas (`obtenerProblemas`, `obtenerIntentos`, `obtenerEnvios`…). |
| [`src/lib/sincronizar.ts`](../src/lib/sincronizar.ts) | El puente con nuestra base: guarda cada envío con su autor y copia los veredictos. |
| [`src/lib/acciones/juez.ts`](../src/lib/acciones/juez.ts) | Server Actions de escritura: enviar código, crear y eliminar problemas. Todas exigen sesión. |
| [`src/app/api/envios/[id]/route.ts`](../src/app/api/envios/[id]/route.ts) | Lo que consulta el navegador cada segundo mientras se juzga un envío. |

## Configuración

Copia `.env.example` como `.env.local` y complétalo. La key y la cuenta se
entregan aparte y no van al repositorio:

```
JUEZ_URL=http://146.83.216.168
JUEZ_API_KEY=...
JUEZ_CORREO=...   # el super usuario
JUEZ_CLAVE=...
```

## Pantallas que usan el juez

| Ruta | Llamadas al juez |
|---|---|
| (cualquiera, la primera vez) | `POST /auth/login` con la cuenta de servicio |
| `/problemas` | `GET /problems` |
| `/problemas/nuevo` | `POST /problems` |
| `/problemas/[id]` | `GET /problems/{id}`, `POST /submissions`, `GET /submissions/{id}` (polling), `DELETE /problems/{id}` |
| `/envios` | `GET /problems` (los envíos salen de nuestra base) |

`GET /problems/{id}/submissions` no se usa: con una sola cuenta devolvería los
envíos de todos sin decir de quién.

El índice (`/`) y el hilo (`/hilo`) siguen con datos de ejemplo: el juez no tiene
ranking, rating, ramos ni foro.

## Resumen del contrato

- Todas las rutas salvo `GET /health` piden `X-API-Key`. Todas salvo `register` y
  `login` piden además `Authorization: Bearer <access_token>`. El token dura 7 días.
- Errores: `{"detail": "mensaje"}`; en 422, `detail` es una lista. 401 se usa
  tanto para la key como para el token; el de la key dice «API key inválida o
  ausente», y así los distingue `ErrorJuez.tokenInvalido`.
- **Problemas.** Se crean con `name`, `description`, `examples` (sólo entradas,
  hasta 20), `constraints`, `languages` (`cpp`/`python`), `solution_language`,
  `solution_code`, `test_inputs` (1 a 50), `time_limit_ms` (100–10000) y
  `memory_limit_mb` (16–1024). Las salidas esperadas las genera el juez corriendo
  la solución; el problema pasa de `preparing` a `ready`, o a `error` con el motivo
  en `status_detail`.
- **Envíos.** `POST /submissions` con `problem_id`, `language`, `code` (hasta 64 KB)
  responde 202 con `verdict: "QUEUED"`. Se consulta `GET /submissions/{id}` cada
  ~1 s hasta que deje de ser `QUEUED`/`RUNNING`. 409 si el problema no está listo,
  422 si el lenguaje no está permitido.
- **Veredictos.** `AC`, `WA`, `TLE`, `RE` (incluye memoria excedida), `CE` (log en
  `detail`), `IE` (falla del juez). Se juzga ejemplos + ocultos en orden y se
  detiene en el primer fallo; se ignoran espacios finales de línea y líneas vacías
  al final; `time_ms` es el caso más lento. C++: `g++ -O2 -std=c++17`. Python 3.11.
- **Sin permisos por ahora:** cualquier usuario autenticado puede crear y borrar
  cualquier problema. Es intencional: hay un único super usuario.

## Permisos (prototipo)

- Mirar problemas y envíos: cualquiera, sin sesión.
- Enviar código y crear problemas: cualquiera con sesión.
- Eliminar un problema: quien lo creó, o un `ADMIN`. Los problemas creados
  directo en el juez no tienen autor conocido: cualquiera con sesión.

Antes de abrirlo a un curso, crear problemas debería quedar para `DOCENTE` y
`ADMIN`.
