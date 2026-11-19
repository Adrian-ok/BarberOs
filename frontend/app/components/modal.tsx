import { useEffect, useRef, type ReactNode } from "react";

export function Modal({ titulo, children, onCerrar, pendiente = false }: {
  titulo: string; children: ReactNode; onCerrar: () => void; pendiente?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const elemento = dialog.current!;
    const focoAnterior = document.activeElement;
    const overflowAnterior = document.body.style.overflow;
    elemento.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      elemento.close();
      document.body.style.overflow = overflowAnterior;
      if (focoAnterior instanceof HTMLElement) focoAnterior.focus();
    };
  }, []);

  return <dialog ref={dialog} aria-labelledby="titulo-modal"
    onCancel={(event) => { event.preventDefault(); if (!pendiente) onCerrar(); }}
    onKeyDown={(event) => {
      if (event.key !== "Tab") return;
      const controles = event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]',
      );
      const primero = controles[0];
      const ultimo = controles[controles.length - 1];
      if (event.shiftKey && document.activeElement === primero) {
        event.preventDefault();
        ultimo?.focus();
      } else if (!event.shiftKey && document.activeElement === ultimo) {
        event.preventDefault();
        primero?.focus();
      }
    }}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-xl backdrop:bg-black/50 sm:p-8 dark:border-white/15 dark:bg-gray-950 dark:text-stone-100">
    <div className="mb-6 flex items-start justify-between gap-4">
      <h2 id="titulo-modal" className="text-2xl font-semibold tracking-tight">{titulo}</h2>
      <button type="button" onClick={onCerrar} disabled={pendiente} aria-label="Cerrar ventana"
        className="shrink-0 rounded-lg px-2 py-1 text-sm hover:bg-neutral-100 disabled:opacity-50 dark:hover:bg-white/10">Cerrar</button>
    </div>
    {children}
  </dialog>;
}
