import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Branch, PermissionKey, Shipment, ShipmentStatus } from '../../../../shared/types/shipment.types';
import { getSessionUser } from '../../services/api-client';
import {
  arriveShipment,
  cancelShipment,
  dispatchShipment,
  listBranches,
  listIncomingShipments,
  listOutgoingShipments,
} from '../../services/shipment.service';
import ActionDialog, { type ActionDialogConfig } from '../ui/ActionDialog';

const labels: Record<ShipmentStatus, string> = {
  REGISTRADO: 'Registrado',
  EN_TRANSITO: 'En tránsito',
  EN_SUCURSAL_DESTINO: 'En destino',
  ENTREGADO: 'Entregado',
  ANULADO: 'Anulado',
};

type Tab = 'despachar' | 'recibir' | 'historial';

export default function DispatchIsland() {
  const user = getSessionUser<{ branchId: string; role: string; permissions?: PermissionKey[] }>();
  const canCancel =
    Boolean(user?.permissions?.includes('shipments.cancel')) ||
    user?.role === 'ADMIN_CENTRAL' ||
    user?.role === 'ENCARGADO_SUCURSAL';
  const [tab, setTab] = useState<Tab>('despachar');
  const [query, setQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [items, setItems] = useState<Shipment[]>([]);

  useEffect(() => {
    listBranches().then(setBranches).catch(() => undefined);
  }, []);

  const visibleItems = useMemo(
    () =>
      branchFilter
        ? items.filter(
            (s) =>
              s.originBranchId === branchFilter ||
              s.destinationBranchId === branchFilter,
          )
        : items,
    [items, branchFilter],
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<ActionDialogConfig | null>(null);

  const load = useCallback(async () => {
    if (!user?.branchId) return;
    try {
      const page =
        tab === 'recibir'
          ? await listIncomingShipments(user.branchId, query)
          : await listOutgoingShipments(user.branchId, {
              query,
              status: tab === 'despachar' ? 'REGISTRADO' : undefined,
            });
      setItems(page.items);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo cargar la lista.');
    }
  }, [tab, query, user?.branchId]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function run(guide: string, action: () => Promise<unknown>, success: string) {
    setBusy(guide);
    setNotice('');
    try {
      await action();
      setNotice(success);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo completar la acción.');
    } finally {
      setBusy(null);
    }
  }

  function cancel(shipment: Shipment) {
    setDialog({
      mode: 'prompt',
      eyebrow: 'Anulación de guía',
      title: `Anular guía #${shipment.guideNumber}`,
      description: `Destino: ${shipment.destinationBranch?.name ?? 'Sucursal'}. Indica claramente por qué se anula esta guía.`,
      inputLabel: 'Motivo de anulación (mín. 5 caracteres)',
      inputPlaceholder: 'Ej. Error en datos del consignatario / cliente desistió',
      minLength: 5,
      required: true,
      danger: true,
      confirmLabel: 'Confirmar anulación →',
      onConfirm: async (reason) => {
        await run(
          shipment.guideNumber,
          () => cancelShipment(shipment.guideNumber, reason),
          `Guía #${shipment.guideNumber} anulada correctamente.`,
        );
      },
    });
  }

  const tabs: Array<[Tab, string]> = [['despachar', 'Por despachar'], ['recibir', 'Por recibir'], ['historial', 'Historial de envíos']];

  return (
    <div className="space-y-4">
      <div className="ns-panel flex flex-wrap items-center justify-between gap-4 p-4 sm:px-6">
        <div className="min-w-0">
          <p className="eyebrow">Logística interdepartamental</p>
          <p className="ns-section-title mt-0.5">
            Flota Northstar · Despacho y arribo en tiempo real
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            Controla las salidas y llegadas confirmadas entre sucursales.
          </p>
        </div>
        <img
          src="/brand/northstar-truck.png"
          alt="Unidad oficial NORTHSTAR"
          className="ns-truck-img h-18 w-auto object-contain sm:h-20"
        />
      </div>

      <div className="ns-panel flex flex-wrap items-center gap-2 p-3.5" role="tablist">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
              tab === id
                ? 'border-[var(--ns-primary)] bg-[var(--ns-primary)] text-[var(--ns-primary-fg)]'
                : 'border-[var(--ns-border)] text-slate-400 hover:border-[var(--ns-primary)] hover:text-[var(--ns-text)]'
            }`}
          >
            {label}
          </button>
        ))}
        <select
          value={branchFilter}
          onChange={(event) => setBranchFilter(event.target.value)}
          aria-label="Filtrar por sede"
          className="ns-input w-full py-2 text-xs sm:ml-auto sm:w-52"
        >
          <option value="">Todas las sedes</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.code} · {branch.name}
            </option>
          ))}
        </select>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar guía, nombre o C.I."
          aria-label="Buscar"
          className="ns-input w-full py-2 text-xs sm:w-60"
        />
      </div>
      {message && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-sm text-red-300">{message}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3 text-sm text-emerald-300">{notice}</p>}
      <div className="ns-panel overflow-hidden">
        {visibleItems.length === 0 ? <p className="p-10 text-center text-slate-500">No hay encomiendas en esta vista.</p> : visibleItems.map((shipment) => (
          <div key={shipment.id} className="grid gap-3 border-b border-white/10 px-5 py-4 md:grid-cols-[110px_1fr_1fr_130px_auto] md:items-center">
            <strong className="text-lg">{shipment.guideNumber}</strong>
            <div><p className="font-semibold">{shipment.consignee.fullName}</p><p className="text-xs text-slate-500">{shipment.originBranch?.name} → {shipment.destinationBranch?.name}</p></div>
            <p className="text-sm text-slate-400">{shipment.items.map((item) => `${item.quantity}× ${item.description}`).join(', ')}</p>
            <span className="w-fit border border-white/30 px-2 py-1 text-xs font-bold uppercase">{labels[shipment.status]}</span>
            <div className="flex gap-2">
              {tab === 'despachar' && <button disabled={busy === shipment.guideNumber} onClick={() => void run(shipment.guideNumber, () => dispatchShipment(shipment.guideNumber), `Guía ${shipment.guideNumber} despachada.`)} className="border border-white bg-white px-3 py-2 text-xs font-bold uppercase text-black disabled:opacity-50">Despachar</button>}
              {tab === 'recibir' && <button disabled={busy === shipment.guideNumber} onClick={() => void run(shipment.guideNumber, () => arriveShipment(shipment.guideNumber), `Guía ${shipment.guideNumber} recibida en sucursal.`)} className="border border-white bg-white px-3 py-2 text-xs font-bold uppercase text-black disabled:opacity-50">Confirmar llegada</button>}
              {canCancel && (shipment.status === 'REGISTRADO' || shipment.status === 'EN_TRANSITO') && tab !== 'recibir' && <button disabled={busy === shipment.guideNumber} onClick={() => cancel(shipment)} className="border border-red-500/60 px-3 py-2 text-xs font-bold uppercase text-red-300 disabled:opacity-50">Anular</button>}
            </div>
          </div>
        ))}
      </div>
      <ActionDialog config={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}
