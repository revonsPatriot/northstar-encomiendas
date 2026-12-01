import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Branch, Shipment } from '../../../../shared/types/shipment.types';
import { getSessionUser } from '../../services/api-client';
import { confirmDelivery, listBranches, listDestinationShipments } from '../../services/shipment.service';
import ConfirmModal from '../ui/ConfirmModal';
import { LoadingBlock } from '../ui/Spinner';

const PAGE = 25;

export default function PickupDeliveryIsland() {
  const user = getSessionUser<{ branchId: string }>();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [total, setTotal] = useState(0);
  const [skip, setSkip] = useState(0);
  const [query, setQuery] = useState('');
  const [originFilter, setOriginFilter] = useState('');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    listBranches().then(setBranches).catch(() => undefined);
  }, []);

  const visibleShipments = useMemo(
    () =>
      originFilter
        ? shipments.filter((s) => s.originBranchId === originFilter)
        : shipments,
    [shipments, originFilter],
  );
  const [selected, setSelected] = useState<Shipment | null>(null);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    if (!user?.branchId) return;
    setLoading(true);
    try {
      const page = await listDestinationShipments(user.branchId, query, skip);
      setShipments(page.items);
      setTotal(page.total);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo cargar la bandeja.');
    } finally {
      setLoading(false);
    }
  }, [user?.branchId, query, skip]);

  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 250);
    return () => clearTimeout(timer);
  }, [refresh]);

  async function deliver(receiverCi: string, payOnDelivery: boolean, notes: string) {
    if (!selected) return;
    try {
      await confirmDelivery(selected.guideNumber, receiverCi, payOnDelivery, notes);
      setSelected(null);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo confirmar la entrega.');
      throw error;
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Entrega en ventanilla</p>
          <h2 className="ns-section-title mt-0.5">Encomiendas listas para entrega</h2>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <select
            value={originFilter}
            onChange={(event) => setOriginFilter(event.target.value)}
            aria-label="Filtrar por sede de origen"
            className="ns-input w-full py-2 text-xs sm:w-52"
          >
            <option value="">Todas las sedes origen</option>
            {branches
              .filter((b) => b.id !== user?.branchId)
              .map((branch) => (
                <option key={branch.id} value={branch.id}>
                  De {branch.code} · {branch.name}
                </option>
              ))}
          </select>
          <input
            value={query}
            onChange={(event) => { setSkip(0); setQuery(event.target.value); }}
            placeholder="Buscar guía, nombre o C.I."
            aria-label="Buscar encomiendas"
            className="ns-input w-full py-2 text-xs sm:w-60"
          />
          <button onClick={() => void refresh()} className="ns-btn-outline px-3.5 py-2 text-xs">Actualizar</button>
        </div>
      </div>
      {message && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-300">{message}</p>}
      <div className="ns-panel overflow-hidden">
        <div className="hidden grid-cols-[105px_1.15fr_1fr_minmax(185px,auto)_140px] gap-4 border-b border-[var(--ns-border)] px-5 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 md:grid"><span>Guía</span><span>Consignatario</span><span>Remitente</span><span>Modalidad</span><span></span></div>
        {loading && shipments.length === 0 ? <LoadingBlock label="Cargando encomiendas listas…" /> : visibleShipments.length === 0 ? <p className="p-10 text-center text-sm text-slate-500">No hay encomiendas pendientes de entrega.</p> : visibleShipments.map((shipment) => {
          const unpaid = shipment.paymentType === 'POR_PAGAR' && !shipment.isPaid;
          return <div key={shipment.id} className={`grid gap-3 border-b border-[var(--ns-border)] px-5 py-4 md:grid-cols-[105px_1.15fr_1fr_minmax(185px,auto)_140px] md:items-center ${unpaid ? 'border-l-4 border-l-red-500 bg-red-950/20' : ''}`}>
            <div><p className="text-xs text-slate-500 md:hidden">Guía</p><strong className="text-sm font-bold tabular-nums">#{shipment.guideNumber}</strong></div>
            <div><p className="text-xs text-slate-500 md:hidden">Consignatario</p><p className="text-sm font-semibold">{shipment.consignee.fullName}</p><p className="text-xs text-slate-500 tabular-nums">{shipment.consignee.ciNit}</p></div>
            <div><p className="text-xs text-slate-500 md:hidden">Remitente</p><p className="text-sm">{shipment.sender.fullName}</p></div>
            <div className="flex flex-wrap items-center">
              <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${unpaid ? 'border-red-500/60 bg-red-500/10 text-red-500' : 'border-emerald-500/50 bg-emerald-500/10 text-emerald-500'}`}>
                {unpaid ? (
                  <>
                    <span>Por pagar</span>
                    <span className="opacity-60">·</span>
                    <span className="font-bold tabular-nums">Bs {Number(shipment.totalAmount).toFixed(2)}</span>
                  </>
                ) : (
                  'Pagado'
                )}
              </span>
            </div>
            <button onClick={() => setSelected(shipment)} className="ns-btn-primary whitespace-nowrap px-3.5 py-2 text-xs">Entregar →</button>
          </div>;
        })}
      </div>
      {total > PAGE && (
        <div className="mt-4 flex items-center justify-between text-xs uppercase text-slate-400">
          <span>{skip + 1}–{Math.min(skip + PAGE, total)} de {total}</span>
          <div className="flex gap-2">
            <button disabled={skip === 0} onClick={() => setSkip(Math.max(0, skip - PAGE))} className="border border-white/20 px-3 py-2 disabled:opacity-40">Anterior</button>
            <button disabled={skip + PAGE >= total} onClick={() => setSkip(skip + PAGE)} className="border border-white/20 px-3 py-2 disabled:opacity-40">Siguiente</button>
          </div>
        </div>
      )}
      <ConfirmModal isOpen={Boolean(selected)} guideNumber={selected?.guideNumber ?? ''} requiresPayment={selected?.paymentType === 'POR_PAGAR' && !selected.isPaid} onClose={() => setSelected(null)} onConfirm={deliver} />
    </div>
  );
}
