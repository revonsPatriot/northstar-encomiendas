import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Package,
  Truck,
  Wallet,
} from 'lucide-react';
import type { DashboardStats } from '../../../../shared/types/shipment.types';
import { FLEET_SHOWCASE } from '../../lib/media-catalog';
import { getSessionUser } from '../../services/api-client';
import { getDashboard } from '../../services/shipment.service';
import AnimatedNumber from '../ui/AnimatedNumber';

export default function DashboardIsland() {
  const user = getSessionUser<{ branchId: string }>();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState('');
  const [fleetIdx, setFleetIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setFleetIdx((idx) => (idx + 1) % FLEET_SHOWCASE.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    getDashboard(user?.branchId)
      .then(setStats)
      .catch((e) =>
        setError(
          e instanceof Error ? e.message : 'No se pudieron cargar las métricas.',
        ),
      );
  }, [user?.branchId]);

  const cards = [
    {
      label: 'EMITIDAS HOY',
      value: stats?.registeredToday ?? 0,
      decimals: 0,
      prefix: '',
      Icon: Package,
      badge: 'hex-badge',
      valueClass: 'text-[var(--ns-primary)]',
      bar: 'from-blue-500 to-sky-400',
    },
    {
      label: 'EN DESTINO (RECOJO)',
      value: stats?.readyForDelivery ?? 0,
      decimals: 0,
      prefix: '',
      Icon: CheckCircle2,
      badge: 'hex-badge hex-badge-emerald',
      valueClass: 'text-emerald-500',
      bar: 'from-emerald-500 to-teal-400',
    },
    {
      label: 'EN RUTA A SUCURSAL',
      value: stats?.incoming ?? 0,
      decimals: 0,
      prefix: '',
      Icon: Truck,
      badge: 'hex-badge hex-badge-cyan',
      valueClass: 'text-sky-500',
      bar: 'from-sky-500 to-cyan-400',
    },
    {
      label: 'POR DESPACHAR',
      value: stats?.outgoingPending ?? 0,
      decimals: 0,
      prefix: '',
      Icon: Clock,
      badge: 'hex-badge hex-badge-amber',
      valueClass: 'text-amber-500',
      bar: 'from-amber-500 to-orange-400',
    },
    {
      label: 'CAJA DEL DÍA',
      value: stats?.cashToday ?? 0,
      decimals: 0,
      prefix: 'Bs ',
      Icon: Wallet,
      badge: 'hex-badge hex-badge-silver',
      valueClass: 'text-[var(--ns-text)]',
      bar: 'from-slate-500 to-slate-300',
    },
  ];

  return (
    <>
      {error && (
        <p
          role="alert"
          className="mb-4 border border-red-500/30 bg-red-950/30 p-3 text-xs font-bold uppercase text-red-300"
        >
          {error}
        </p>
      )}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map(({ label, value, decimals, prefix, Icon, badge, valueClass, bar }, idx) => (
          <div
            key={label}
            style={{ animationDelay: `${idx * 65}ms` }}
            className="animate-fade-up card-interactive ns-panel relative flex flex-col justify-between overflow-hidden p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="eyebrow truncate">{label}</p>
                {stats ? (
                  <AnimatedNumber
                    value={value}
                    decimals={decimals}
                    prefix={prefix}
                    className={`display-heading mt-2 block text-4xl xl:text-5xl ${valueClass}`}
                  />
                ) : (
                  <div className="skeleton mt-2 h-10 w-20" />
                )}
              </div>
              <span className={`${badge} shrink-0`}>
                <Icon className="h-5 w-5" />
              </span>
            </div>
            <div className={`mt-4 h-1 w-full bg-gradient-to-r ${bar} opacity-80`} />
          </div>
        ))}
      </section>

      <section className="ns-panel ns-truck-showcase ns-motion-beam mt-6 grid gap-6 p-6 xl:grid-cols-12 xl:p-7">
        <div className="flex flex-col justify-between xl:col-span-6">
          <div>
            <p className="eyebrow">Centro operativo de sucursal</p>
            <h2 className="display-heading mt-1 text-2xl sm:text-4xl">
              Flota <span className="text-gradient">Volvo NORTHSTAR</span> en ruta
            </h2>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              Emite guías con cálculo automático en tiempo real, coordina el despacho de nuestras unidades Volvo FH y verifica entregas con C.I.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href="/panel/nueva-encomienda" className="ns-btn-primary">
                <span>Emitir nueva guía →</span>
              </a>
              <a href="/panel/operaciones" className="ns-btn-outline">
                <span>Operaciones y entregas</span>
              </a>
              <a href="/panel/caja" className="ns-btn-outline">
                <span>Caja del día</span>
              </a>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-4 border-t border-[var(--ns-border)] pt-4">
            <img
              src="/brand/northstar-truck.png"
              alt="Emblema camión NORTHSTAR"
              className="ns-truck-img h-16 w-auto object-contain"
            />
            <div className="text-xs">
              <p className="font-extrabold uppercase tracking-wider text-[var(--ns-primary)]">
                {FLEET_SHOWCASE[fleetIdx].model}
              </p>
              <p className="text-slate-300">{FLEET_SHOWCASE[fleetIdx].spec}</p>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:col-span-6">
          {FLEET_SHOWCASE.map((unit, idx) => (
            <button
              type="button"
              key={unit.id}
              onClick={() => setFleetIdx(idx)}
              className={`ns-media-card relative h-56 overflow-hidden rounded-xl border text-left transition sm:h-64 ${
                fleetIdx === idx
                  ? 'border-[var(--ns-primary)] shadow-xl'
                  : 'border-[var(--ns-border)] opacity-85 hover:border-[var(--ns-primary)] hover:opacity-100'
              }`}
            >
              <img src={unit.src} alt={unit.alt} className="h-full w-full object-cover" />
              <div className="ns-photo-scrim absolute inset-0" />
              <div className="ns-photo-caption absolute inset-x-0 bottom-0 p-4">
                <span className="rounded-md border border-sky-400/50 bg-sky-500/30 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                  {unit.model}
                </span>
                <p className="ns-photo-caption mt-1 text-sm font-bold leading-snug">{unit.title}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
