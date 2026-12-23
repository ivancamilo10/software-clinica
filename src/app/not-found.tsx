import Link from "next/link";

export default function NoEncontrada() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="card max-w-md p-8 text-center">
        <h1 className="text-2xl font-semibold">No encontramos esa página</h1>
        <p className="mt-2 text-sm text-muted">El enlace puede estar incompleto o lo que buscas ya no existe. Desde el inicio puedes buscar al paciente o abrir la agenda.</p>
        <Link href="/" className="btn-primary mt-6 inline-flex">
          Ir al inicio
        </Link>
      </div>
    </main>
  );
}
