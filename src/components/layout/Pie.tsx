import Link from "next/link";

export default function Pie() {
  return (
    <footer className="foot">
      <div className="wrap foot-in">
        <span>Proyecto académico · Taller de Ingeniería · Universidad Austral de Chile.</span>
        <span className="foot-links">
          <Link href="/estilos">Estilos</Link>
        </span>
      </div>
    </footer>
  );
}
