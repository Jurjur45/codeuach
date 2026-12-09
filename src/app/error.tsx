"use client";

// Lo que se ve si una página falla al cargar, típicamente porque el juez no
// responde o falta JUEZ_API_KEY. En desarrollo se muestra el motivo; en
// producción Next.js lo oculta y sólo queda el código para buscar en el log.

export default function ErrorPagina({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="fx">
      <div className="wrap" style={{ paddingBlock: 48 }}>
        <section className="block">
          <div className="block-bar">
            <h2>No se pudo cargar esta página</h2>
          </div>
          <div className="pad">
            <p style={{ marginTop: 0 }}>
              Lo más probable es que el juez virtual no esté respondiendo. Inténtalo de nuevo en
              unos segundos.
            </p>
            {process.env.NODE_ENV !== "production" && <pre className="code">{error.message}</pre>}
            {error.digest && <p className="faint mono">código: {error.digest}</p>}
            <button type="button" className="btn btn--chico" onClick={reset}>
              Reintentar
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
