# codeuach

Proyecto para el ramo de Construcción de Software: CodeUACh, un juez de
programación con foro para los ramos de la Universidad Austral de Chile.

Está hecho en [Next.js](https://nextjs.org) y usa el juez virtual Di-Judge para
compilar y juzgar los envíos. Cómo se conectan los dos está en
[docs/contrato-api-juez.md](docs/contrato-api-juez.md); el modelo de datos
propio, en [docs/modelo-de-datos.md](docs/modelo-de-datos.md).

## Cómo correrlo

Requiere Node.js 20 o superior y pnpm.

1. Copia `.env.example` como `.env.local` y complétalo: la base de Supabase
   (`DATABASE_URL`, `DIRECT_URL`), el login (`NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) y el juez (`JUEZ_API_KEY`,
   `JUEZ_CORREO`, `JUEZ_CLAVE`). Los secretos se entregan aparte y no se suben
   al repositorio.
2. Instala, crea las tablas y levanta el servidor de desarrollo:

   ```bash
   pnpm install
   pnpm db:migrate
   pnpm dev
   ```

3. Abre [http://localhost:3000/ingresar?registro=1](http://localhost:3000/ingresar?registro=1),
   crea una cuenta y entra a **Problemas**.

En Supabase, mientras sea un prototipo, conviene desactivar *Authentication →
Sign In / Providers → Email → Confirm email*: el correo gratuito de Supabase
sólo envía unos pocos mensajes por hora.
