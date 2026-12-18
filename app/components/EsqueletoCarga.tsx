/**
 * Silueta de la app interna mientras llegan las localizaciones: cabecera, catálogo y mapa en escritorio; cabecera, mapa y
 * barra inferior en el móvil. Solo formas, sin datos. El enlace de cliente (`vista=cliente`) no la usa: conserva su aviso.
 */
export default function EsqueletoCarga() {
  return (
    <div className="esqueleto-fondo flex min-h-screen flex-col" data-esqueleto-carga="" role="status">
      <span className="sr-only">Cargando localizaciones…</span>

      {/* Cabecera: marca y proyecto, buscador, acción principal, herramientas y cuenta */}
      <div aria-hidden="true" className="esqueleto-panel flex h-16 shrink-0 items-center gap-3 border-b border-black/5 px-3 sm:px-4 xl:gap-5 xl:px-6">
        <div className="flex shrink-0 items-center gap-3">
          <div className="esqueleto h-5 w-28" />
          <div className="esqueleto hidden h-10 w-36 rounded-full sm:block" />
        </div>
        <div className="flex min-w-0 flex-1 justify-center">
          <div className="esqueleto hidden h-10 w-full max-w-[560px] rounded-full md:block" />
        </div>
        <div className="esqueleto hidden h-10 w-44 rounded-full xl:block" />
        <div className="esqueleto hidden size-10 rounded-full sm:block xl:hidden" />
        <div className="esqueleto size-10 rounded-full" />
        <div className="esqueleto size-10 rounded-full" />
      </div>

      {/* Pestañas de vistas (escritorio) */}
      <div aria-hidden="true" className="esqueleto-panel hidden h-11 shrink-0 items-center gap-7 border-b border-black/5 px-4 md:flex xl:px-6">
        {["w-12", "w-16", "w-24", "w-24", "w-16", "w-20", "w-36"].map((ancho, indice) => (
          <div className={`esqueleto h-3 ${ancho}`} key={indice} />
        ))}
      </div>

      <div aria-hidden="true" className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[45%_55%]">
        {/* Catálogo (escritorio) */}
        <div className="esqueleto-panel hidden min-h-0 flex-col gap-5 overflow-hidden border-r border-black/5 px-6 pt-5 md:flex">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-2.5">
              <div className="esqueleto h-8 w-52" />
              <div className="esqueleto h-3 w-64" />
            </div>
            <div className="esqueleto h-10 w-40 rounded-full" />
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="esqueleto h-8 w-56 rounded-full" />
            <div className="esqueleto h-8 w-28 rounded-full" />
            <div className="esqueleto h-8 w-24 rounded-full" />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            {[0, 1].map((tarjeta) => (
              <div className="space-y-3" key={tarjeta}>
                <div className="esqueleto aspect-[16/10] w-full rounded-xl" />
                <div className="esqueleto h-3 w-1/2" />
                <div className="esqueleto h-7 w-4/5" />
                <div className="flex gap-1.5">
                  <div className="esqueleto h-5 w-16" />
                  <div className="esqueleto h-5 w-20" />
                  <div className="esqueleto h-5 w-14" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Mapa */}
        <div className="esqueleto-mapa relative min-h-[calc(100dvh-8rem)] md:min-h-0">
          <div className="esqueleto absolute left-[38%] top-[34%] size-4 rounded-full" />
          <div className="esqueleto absolute left-[56%] top-[48%] size-4 rounded-full" />
          <div className="esqueleto absolute left-[47%] top-[62%] size-4 rounded-full" />
        </div>
      </div>

      {/* Barra inferior del móvil */}
      <div aria-hidden="true" className="esqueleto-panel fixed inset-x-0 bottom-0 flex h-16 items-center justify-around border-t border-black/5 px-4 pb-[env(safe-area-inset-bottom,0px)] md:hidden">
        {[0, 1, 2, 3, 4].map((boton) => (
          <div className="esqueleto size-8 rounded-full" key={boton} />
        ))}
      </div>
    </div>
  );
}
