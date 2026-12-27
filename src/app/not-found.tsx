import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="font-mono text-sm font-bold text-teal-600 dark:text-teal-400">404</p>
        <h1 className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
          Page introuvable
        </h1>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          La page demandée n’existe pas ou a été déplacée.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center justify-center rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
        >
          Retour à l’outil DIM
        </Link>
      </div>
    </main>
  );
}
