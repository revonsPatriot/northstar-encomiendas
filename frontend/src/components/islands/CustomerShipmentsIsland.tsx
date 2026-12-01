import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Package, RefreshCw, Search } from 'lucide-react';
import type {
  CustomerShipment,
  ShipmentStatus,
} from '../../../../shared/types/shipment.types';
import { getMyShipments } from '../../services/account.service';
import { LoadingBlock } from '../ui/Spinner';

const statusLabels: Record<ShipmentStatus, string> = {
  REGISTRADO: 'Recibido en origen',
  EN_TRANSITO: 'En tránsito',
  EN_SUCURSAL_DESTINO: 'Disponible en destino',
  ENTREGADO: 'Entregado',
  ANULADO: 'Anulado',
};

const statusBadgeClasses: Record<ShipmentStatus, string> = {
  REGISTRADO: 'border-sky-500/35 bg-sky-500/12 text-sky-400',
  EN_TRANSITO: 'border-cyan-500/35 bg-cyan-500/12 text-cyan-400',
  EN_SUCURSAL_DESTINO: 'border-amber-500/35 bg-amber-500/12 text-amber-400',
  ENTREGADO: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-400',
  ANULADO: 'border-red-500/35 bg-red-500/12 text-red-400',
};

const dateLabel = (value: string) =>
  new Intl.DateTimeFormat('es-BO', { dateStyle: 'medium' }).format(new Date(value));

type FilterTab = 'TODOS' | 'ACTIVOS' | 'ENTREGADOS';

export default function CustomerShipmentsIsland() {
  const [shipments, setShipments] = useState<CustomerShipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<FilterTab>('TODOS');
  const [search, setSearch] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      setShipments(await getMyShipments());
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No pudimos cargar tus envíos.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shipments.filter((s) => {
      if (filter === 'ACTIVOS' && (s.status === 'ENTREGADO' || s.status === 'ANULADO')) {
        return false;
      }
      if (filter === 'ENTREGADOS' && s.status !== 'ENTREGADO') {
        return false;
      }
      if (!q) return true;
      return (
        s.guideNumber.toLowerCase().includes(q) ||
        s.originBranch.name.toLowerCase().includes(q) ||
        s.destinationBranch.name.toLowerCase().includes(q)
      );
    });
  }, [shipments, filter, search]);

  if (loading) {
    return <LoadingBlock label="Cargando tus envíos…" />;
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="display-heading text-2xl sm:text-3xl">Tus guías, en un solo lugar</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-400">
            Aquí aparecen los envíos asociados a tu C.I. como remitente o destinatario.
            Por privacidad no se exponen teléfonos ni montos.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="ns-btn-outline inline-flex items-center gap-2 px-3.5 py-2 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Actualizar
        </button>
      </div>

      {shipments.length > 0 && (
        <div className="ns-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'TODOS', label: `Todos (${shipments.length})` },
                {
                  id: 'ACTIVOS',
                  label: `En curso (${shipments.filter((s) => s.status !== 'ENTREGADO' && s.status !== 'ANULADO').length})`,
                },
                {
                  id: 'ENTREGADOS',
                  label: `Entregados (${shipments.filter((s) => s.status === 'ENTREGADO').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                  filter === tab.id
                    ? 'border-[var(--ns-primary)] bg-[var(--ns-primary-soft)] text-[var(--ns-primary)]'
                    : 'border-transparent text-slate-400 hover:border-[var(--ns-border)] hover:text-[var(--ns-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por guía o ciudad…"
              aria-label="Buscar envío"
              className="ns-input py-2 pl-9 text-xs"
            />
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/30 p-4 text-sm font-semibold text-red-300">
          {error}
        </p>
      )}

      {!error && shipments.length === 0 && (
        <div className="ns-panel px-6 py-12 text-center">
          <Package className="mx-auto h-9 w-9 text-[var(--ns-primary)]" />
          <h3 className="display-heading mt-4 text-2xl">Todavía no hay envíos asociados</h3>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
            Cuando una guía se registre con tu C.I. como remitente o destinatario,
            podrás seguirla desde aquí.
          </p>
          <a href="/rutas" className="ns-btn-primary mt-6 inline-flex">
            Explorar rutas <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      )}

      {!error && shipments.length > 0 && filtered.length === 0 && (
        <div className="ns-panel px-6 py-10 text-center">
          <p className="text-sm font-semibold text-slate-400">
            No encontramos envíos que coincidan con el filtro aplicado.
          </p>
        </div>
      )}

      <div className="space-y-3">
        {filtered.map((shipment) => (
          <article
            key={shipment.guideNumber}
            className="ns-panel card-interactive grid gap-4 p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-base font-extrabold tracking-wide">#{shipment.guideNumber}</span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusBadgeClasses[shipment.status]}`}
                >
                  {statusLabels[shipment.status]}
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold">
                {shipment.originBranch.name}{' '}
                <span className="text-[var(--ns-primary)]">→</span>{' '}
                {shipment.destinationBranch.name}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {shipment.sentByYou && shipment.receivedByYou
                  ? 'Remitente y destinatario'
                  : shipment.sentByYou
                    ? 'Envío realizado por ti'
                    : 'Envío dirigido a ti'}
                {' · '}
                {dateLabel(shipment.createdAt)}
              </p>
            </div>
            <a
              href={`/rastreo?guia=${encodeURIComponent(shipment.guideNumber)}`}
              className="ns-btn-outline inline-flex items-center gap-2 px-3.5 py-2 text-xs"
            >
              Ver seguimiento <ArrowUpRight className="h-4 w-4" />
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
