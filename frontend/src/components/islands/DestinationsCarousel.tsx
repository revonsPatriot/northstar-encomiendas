import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin, Pause, Play, Sparkles } from 'lucide-react';
import type { Branch } from '../../../../shared/types/shipment.types';
import { DESTINATION_SHOWCASE, type DestinationMedia } from '../../lib/media-catalog';

interface DestinationsCarouselProps {
  branches?: Branch[];
  onSelectBranch?: (branchId: string) => void;
}

function matchBranchForMedia(media: DestinationMedia, branches: Branch[]): Branch | undefined {
  if (media.id === 'el-alto') {
    return branches.find((b) => `${b.code} ${b.name}`.toLowerCase().includes('alto'));
  }
  return branches.find((b) => {
    const text = `${b.code} ${b.name} ${b.department}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (media.id === 'la-paz' && text.includes('alto')) return false;
    return media.matchTokens.some((token) => text.includes(token));
  });
}

export default function DestinationsCarousel({
  branches = [],
  onSelectBranch,
}: DestinationsCarouselProps) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = DESTINATION_SHOWCASE.length;
  const current = DESTINATION_SHOWCASE[active];
  const linkedBranch = matchBranchForMedia(current, branches);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActive((idx) => (idx + 1) % count);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [paused, count]);

  function go(step: -1 | 1) {
    setActive((idx) => (idx + step + count) % count);
  }

  function handleSelectSlide(media: DestinationMedia) {
    const target = matchBranchForMedia(media, branches);
    if (target && onSelectBranch) {
      onSelectBranch(target.id);
    }
  }

  return (
    <section
      className="ns-container"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            Destinos de Bolivia
          </p>
          <h2 className="display-heading mt-1 text-3xl md:text-4xl">
            Nuestras ciudades en <span className="text-gradient">movimiento</span>
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            aria-label={paused ? 'Reanudar carrusel' : 'Pausar carrusel'}
            className="ns-btn-outline px-3 py-2 text-xs"
            title={paused ? 'Reanudar rotación' : 'Pausar rotación'}
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Destino anterior"
            className="ns-btn-outline px-3 py-2"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Siguiente destino"
            className="ns-btn-outline px-3 py-2"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Escenario principal del carrusel */}
      <div className="grid items-stretch gap-4 lg:grid-cols-12">
        <div className="ns-panel relative flex flex-col overflow-hidden lg:col-span-8">
          <div className="relative min-h-[320px] w-full flex-1 overflow-hidden sm:min-h-[420px]">
            {DESTINATION_SHOWCASE.map((item, idx) => (
              <img
                key={item.id}
                src={item.src}
                alt={item.alt}
                className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ${
                  idx === active ? 'ns-ken-burns opacity-100' : 'pointer-events-none scale-105 opacity-0'
                }`}
              />
            ))}
            <div className="ns-photo-scrim absolute inset-0" />

            {/* Datos sobre la fotografía */}
            <div className="ns-photo-caption absolute inset-x-0 bottom-0 p-5 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                  <MapPin className="h-3 w-3" />
                  {current.department}
                </span>
                {linkedBranch && (
                  <span className="rounded-full border border-white/25 bg-[#0b1633]/70 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                    {linkedBranch.code} · {linkedBranch.name}
                  </span>
                )}
              </div>

              <h3 className="display-heading ns-photo-caption mt-2.5 text-3xl sm:text-4xl">
                {current.city}
              </h3>
              <p className="ns-photo-sub mt-1 text-xs font-semibold uppercase tracking-wider opacity-90">
                {current.landmark}
              </p>
              <p className="ns-photo-sub mt-2 max-w-xl text-sm">
                {current.tagline}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                {linkedBranch && onSelectBranch ? (
                  <button
                    type="button"
                    onClick={() => handleSelectSlide(current)}
                    className="ns-btn-primary px-4 py-2.5 text-xs"
                  >
                    <span>Cotizar ruta con {current.city} →</span>
                  </button>
                ) : (
                  <a href="/rutas" className="ns-btn-primary px-4 py-2.5 text-xs">
                    <span>Explorar rutas a {current.city} →</span>
                  </a>
                )}
                <span className="ns-photo-sub text-xs font-semibold tabular-nums">
                  {active + 1} / {count}
                </span>
              </div>
            </div>
          </div>

          {/* Barra de progreso / indicadores */}
          <div className="flex gap-1.5 bg-[#0b1633] p-2">
            {DESTINATION_SHOWCASE.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(idx)}
                aria-label={`Ver ${item.city}`}
                className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                  idx === active
                    ? 'bg-white'
                    : 'bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Miniaturas interactivas laterales */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:col-span-4 lg:grid-cols-1">
          {DESTINATION_SHOWCASE.map((item, idx) => {
            const isSelected = idx === active;
            const branchMatch = matchBranchForMedia(item, branches);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActive(idx);
                  if (branchMatch && onSelectBranch) onSelectBranch(branchMatch.id);
                }}
                className={`ns-media-card group flex flex-col overflow-hidden rounded-xl border text-left transition-all duration-300 lg:flex-row ${
                  isSelected
                    ? 'border-[var(--ns-primary)] bg-[var(--ns-primary-soft)] shadow-md'
                    : 'border-[var(--ns-border)] bg-[var(--ns-surface)] hover:border-[var(--ns-border-strong)]'
                }`}
              >
                <div className="h-20 w-full shrink-0 overflow-hidden lg:h-full lg:w-24">
                  <img
                    src={item.src}
                    alt={item.alt}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-center p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {item.department}
                    </span>
                    {branchMatch && (
                      <span className="rounded bg-[var(--ns-surface-alt)] px-1.5 py-0.5 text-[10px] font-bold">
                        {branchMatch.code}
                      </span>
                    )}
                  </div>
                  <p className="display-heading mt-0.5 truncate text-base">
                    {item.city}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                    {item.landmark}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
