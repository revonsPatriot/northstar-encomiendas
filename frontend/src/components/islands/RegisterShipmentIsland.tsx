import { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, Calculator, Check, Minus, Plus, RotateCcw, Trash2, Users } from 'lucide-react';
import type { Branch, Customer, PaymentType, Route, Shipment } from '../../../../shared/types/shipment.types';
import { getSessionUser, isNetworkError } from '../../services/api-client';
import { countQueuedShipments, enqueueShipment, newRequestId, syncQueuedShipments } from '../../lib/offline-queue';
import {
  listBranches,
  listRoutes,
  listSavedCustomers,
  registerShipment,
  saveCustomer,
  searchCustomers,
} from '../../services/shipment.service';
import { Spinner } from '../ui/Spinner';
import ThermalTicket from '../ui/ThermalTicket';

interface ItemForm {
  quantity: number;
  description: string;
  weightKg: number;
  subtotal: number;
  manualSubtotal?: boolean;
}

const emptyItem = (route?: Route): ItemForm => ({
  quantity: 1,
  description: '',
  weightKg: 0,
  subtotal: route ? Math.round(Number(route.basePrice) * 100) / 100 : 0,
  manualSubtotal: false,
});

function calcRouteItemSubtotal(item: Pick<ItemForm, 'quantity' | 'weightKg'>, route: Route): number {
  const qty = Math.max(1, Number(item.quantity || 1));
  const kg = Math.max(0, Number(item.weightKg || 0));
  const value = qty * Number(route.basePrice) + kg * Number(route.pricePerKg);
  return Math.round(value * 100) / 100;
}

function phoneDigitCount(phone?: string | null): number {
  return (phone ?? '').replace(/\D/g, '').length;
}

export default function RegisterShipmentIsland() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [savedCustomers, setSavedCustomers] = useState<Customer[]>([]);
  const [sender, setSender] = useState<Customer>({ fullName: '', ciNit: '', phone: '' });
  const [consignee, setConsignee] = useState<Customer>({ fullName: '', ciNit: '', phone: '' });
  const [senderResults, setSenderResults] = useState<Customer[]>([]);
  const [consigneeResults, setConsigneeResults] = useState<Customer[]>([]);
  const [savingPerson, setSavingPerson] = useState<'sender' | 'consignee' | null>(null);
  const [savedBadge, setSavedBadge] = useState<'sender' | 'consignee' | null>(null);
  const [destinationBranchId, setDestinationBranchId] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>('PAGADO_ORIGEN');
  const [autoTariff, setAutoTariff] = useState(true);
  const [items, setItems] = useState<ItemForm[]>([emptyItem()]);
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const user = getSessionUser<{ branchId: string }>();

  const [requestId, setRequestId] = useState(() => newRequestId());
  const [pending, setPending] = useState(0);

  async function runSync() {
    const result = await syncQueuedShipments();
    setPending(result.pending);
    if (result.synced > 0) setNotice(`${result.synced} envío(s) pendiente(s) sincronizado(s) correctamente.`);
    if (result.failed > 0) {
      setMessage(`${result.failed} envío(s) en cola fueron rechazados por el servidor. Revísalos con el administrador.`);
    }
  }

  useEffect(() => {
    void countQueuedShipments().then(setPending);
    void runSync();
    window.addEventListener('online', runSync);
    return () => window.removeEventListener('online', runSync);
  }, []);

  useEffect(() => {
    listBranches()
      .then(setBranches)
      .catch((error) =>
        setMessage(error instanceof Error ? error.message : 'No pudimos cargar la lista de sucursales.'),
      );
    listRoutes().then(setRoutes).catch(() => undefined);
    listSavedCustomers().then(setSavedCustomers).catch(() => undefined);
  }, []);

  const activeRoute = useMemo(
    () => routes.find((r) => r.originBranchId === user?.branchId && r.destinationBranchId === destinationBranchId),
    [routes, user?.branchId, destinationBranchId],
  );

  useEffect(() => {
    if (!autoTariff || !activeRoute) return;
    setItems((current) =>
      current.map((item) =>
        item.manualSubtotal
          ? item
          : { ...item, subtotal: calcRouteItemSubtotal(item, activeRoute) },
      ),
    );
  }, [activeRoute, autoTariff]);

  function applyRouteTariffAll() {
    if (!activeRoute) return;
    setAutoTariff(true);
    setItems((current) =>
      current.map((item) => ({
        ...item,
        manualSubtotal: false,
        subtotal: calcRouteItemSubtotal(item, activeRoute),
      })),
    );
  }

  const totalUnits = useMemo(
    () => items.reduce((sum, item) => sum + Math.max(1, Number(item.quantity || 1)), 0),
    [items],
  );
  const totalKg = useMemo(
    () => items.reduce((sum, item) => sum + Math.max(0, Number(item.weightKg || 0)), 0),
    [items],
  );
  const total = useMemo(
    () => items.reduce((sum, item) => sum + Math.max(0, Number(item.subtotal || 0)), 0),
    [items],
  );

  function updateItem(index: number, patch: Partial<ItemForm>) {
    setItems((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        const next: ItemForm = { ...item, ...patch };
        if (
          patch.subtotal === undefined &&
          autoTariff &&
          activeRoute &&
          !next.manualSubtotal &&
          (patch.quantity !== undefined || patch.weightKg !== undefined)
        ) {
          next.subtotal = calcRouteItemSubtotal(next, activeRoute);
        }
        return next;
      }),
    );
  }

  async function search(query: string, type: 'sender' | 'consignee') {
    if (query.trim().length < 2) {
      type === 'sender' ? setSenderResults([]) : setConsigneeResults([]);
      return;
    }
    try {
      const results = await searchCustomers(query);
      type === 'sender' ? setSenderResults(results) : setConsigneeResults(results);
    } catch {
      // Sin conexión: se continúa registrando manualmente.
    }
  }

  function selectCustomer(customer: Customer, type: 'sender' | 'consignee') {
    const cleanCustomer: Customer = {
      id: customer.id,
      fullName: customer.fullName,
      ciNit: customer.ciNit ?? '',
      phone: customer.phone ?? '',
    };
    type === 'sender' ? setSender(cleanCustomer) : setConsignee(cleanCustomer);
    type === 'sender' ? setSenderResults([]) : setConsigneeResults([]);
  }

  function selectSavedById(id: string, type: 'sender' | 'consignee') {
    if (!id) return;
    const picked = savedCustomers.find((c) => c.id === id);
    if (picked) selectCustomer(picked, type);
  }

  async function handleSavePerson(type: 'sender' | 'consignee') {
    const person = type === 'sender' ? sender : consignee;
    const roleLabel = type === 'sender' ? 'remitente' : 'consignatario';
    setMessage('');
    setNotice('');

    if (person.fullName.trim().length < 2) {
      setMessage(`Ingresa el nombre completo del ${roleLabel} antes de guardarlo.`);
      return;
    }
    const ci = (person.ciNit ?? '').trim();
    if (!/^[0-9A-Za-z-]{6,20}$/.test(ci)) {
      setMessage(`El C.I. / NIT del ${roleLabel} debe tener al menos 6 caracteres.`);
      return;
    }
    if (phoneDigitCount(person.phone) < 8) {
      setMessage(`El teléfono del ${roleLabel} debe tener al menos 8 dígitos.`);
      return;
    }

    setSavingPerson(type);
    try {
      const saved = await saveCustomer({
        fullName: person.fullName.trim(),
        ciNit: ci,
        phone: (person.phone ?? '').trim(),
      });
      selectCustomer(saved, type);
      const refreshed = await listSavedCustomers();
      setSavedCustomers(refreshed);
      setSavedBadge(type);
      window.setTimeout(() => setSavedBadge(null), 2600);
      setNotice(`Datos de ${saved.fullName} guardados para próximos envíos.`);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : `No se pudieron guardar los datos del ${roleLabel}.`,
      );
    } finally {
      setSavingPerson(null);
    }
  }

  async function submit(event: { preventDefault(): void }) {
    event.preventDefault();
    setMessage('');
    setNotice('');

    if (!user?.branchId) {
      setMessage('No encontramos tu sesión activa. Vuelve a iniciar sesión.');
      return;
    }
    if (!destinationBranchId) {
      setMessage('Selecciona la sucursal de destino antes de emitir la guía.');
      return;
    }
    if (sender.fullName.trim().length < 2) {
      setMessage('Ingresa el nombre completo del remitente.');
      return;
    }
    if ((sender.ciNit ?? '').trim().length < 6) {
      setMessage('El C.I. / NIT del remitente debe tener al menos 6 caracteres.');
      return;
    }
    if (phoneDigitCount(sender.phone) < 8) {
      setMessage('El teléfono del remitente debe tener al menos 8 dígitos.');
      return;
    }
    if (consignee.fullName.trim().length < 2) {
      setMessage('Ingresa el nombre completo del consignatario.');
      return;
    }
    if ((consignee.ciNit ?? '').trim().length < 6) {
      setMessage('El C.I. / NIT del consignatario debe tener al menos 6 caracteres.');
      return;
    }
    if (phoneDigitCount(consignee.phone) < 8) {
      setMessage('El teléfono del consignatario debe tener al menos 8 dígitos.');
      return;
    }
    if (sender.ciNit?.trim() && sender.ciNit.trim() === consignee.ciNit?.trim()) {
      setMessage('El remitente y el consignatario no pueden compartir el mismo número de C.I.');
      return;
    }
    if (
      sender.phone?.replace(/\D/g, '') &&
      sender.phone.replace(/\D/g, '') === consignee.phone?.replace(/\D/g, '')
    ) {
      setMessage('El remitente y el consignatario deben tener números de teléfono únicos.');
      return;
    }

    const invalidItemIndex = items.findIndex(
      (item) => !item.description.trim() || Number(item.quantity) < 1 || Number(item.subtotal) < 0,
    );
    if (invalidItemIndex >= 0) {
      setMessage(`Completa la descripción y una cantidad válida en la fila ${invalidItemIndex + 1} de ítems.`);
      return;
    }
    if (total <= 0) {
      setMessage('El monto total de la encomienda debe ser mayor a Bs 0.00.');
      return;
    }

    setSaving(true);
    try {
      const request = {
        originBranchId: user.branchId,
        destinationBranchId,
        sender,
        consignee,
        paymentType,
        totalAmount: Math.round(total * 100) / 100,
        items: items.map((item) => ({
          quantity: Math.max(1, Number(item.quantity)),
          description: item.description.trim(),
          weightKg: item.weightKg > 0 ? Number(item.weightKg) : undefined,
          subtotal: Math.round(Math.max(0, Number(item.subtotal)) * 100) / 100,
        })),
        clientRequestId: requestId,
      };
      try {
        const created = await registerShipment(request);
        setShipment(created);
        setNotice(`Guía #${created.guideNumber} emitida por Bs ${Number(created.totalAmount).toFixed(2)}.`);
        listSavedCustomers().then(setSavedCustomers).catch(() => undefined);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        await enqueueShipment(request);
        setShipment(null);
        setPending(await countQueuedShipments());
        setNotice('Sin conexión: guardamos el envío en este equipo y se sincronizará automáticamente al volver internet.');
      }
      setRequestId(newRequestId());
      setItems([emptyItem(autoTariff ? activeRoute : undefined)]);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'No se pudo registrar la encomienda. Revisa los datos e intenta nuevamente.',
      );
    } finally {
      setSaving(false);
    }
  }

  const originBranch = useMemo(
    () => branches.find((b) => b.id === user?.branchId),
    [branches, user?.branchId],
  );
  const destinationBranch = useMemo(
    () => branches.find((b) => b.id === destinationBranchId),
    [branches, destinationBranchId],
  );
  const step1Ready = Boolean(destinationBranchId);
  const step2Ready = Boolean(
    sender.fullName.trim() &&
      consignee.fullName.trim() &&
      (sender.ciNit ?? '').trim().length >= 6 &&
      (consignee.ciNit ?? '').trim().length >= 6,
  );
  const step3Ready = items.some((i) => i.description.trim().length > 0 && i.subtotal > 0);

  return (
    <div className="animate-fade-up grid gap-7 xl:grid-cols-[minmax(0,1fr)_360px]">
      <form noValidate onSubmit={submit} className="space-y-5">
        {/* Indicador visual de progreso */}
        <div className="ns-panel grid grid-cols-3 gap-2 p-3">
          {[
            { n: '1', label: 'Ruta y pago', done: step1Ready },
            { n: '2', label: 'Personas', done: step2Ready },
            { n: '3', label: 'Paquetes', done: step3Ready },
          ].map((step) => (
            <div
              key={step.n}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                step.done
                  ? 'bg-[var(--ns-primary)] text-[var(--ns-primary-fg)]'
                  : 'bg-[var(--ns-surface-alt)] text-slate-400'
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold">
                {step.done ? <Check className="h-3 w-3" /> : step.n}
              </span>
              <span className="truncate">{step.label}</span>
            </div>
          ))}
        </div>

        {pending > 0 && (
          <p className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-sm font-semibold text-amber-200">
            {pending} envío(s) guardado(s) sin conexión, pendientes de sincronizar.
          </p>
        )}

        {/* Paso 1: Ruta y modalidad */}
        <section className="ns-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Paso 1</p>
              <h2 className="display-heading text-xl">Ruta y modalidad</h2>
            </div>
            <span className="rounded-full border border-[var(--ns-border)] bg-[var(--ns-surface-alt)] px-3 py-1 text-xs font-semibold">
              Origen: {originBranch ? `${originBranch.code} · ${originBranch.name}` : 'Sucursal activa'}
            </span>
          </div>

          <div className="mt-5 space-y-4">
            <label className="block text-xs font-semibold text-slate-400">
              Sucursal de destino
              <select
                value={destinationBranchId}
                onChange={(event) => setDestinationBranchId(event.target.value)}
                className="ns-input mt-1.5"
              >
                <option value="">Selecciona una sucursal…</option>
                {branches
                  .filter((branch) => branch.id !== user?.branchId)
                  .map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.code} · {branch.name}
                    </option>
                  ))}
              </select>
            </label>

            <div>
              <p className="text-xs font-semibold text-slate-400">Modalidad de cobro</p>
              <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                {(
                  [
                    { id: 'PAGADO_ORIGEN', title: 'Pagado en origen', desc: 'El remitente cancela ahora en ventanilla' },
                    { id: 'POR_PAGAR', title: 'Por pagar en destino', desc: 'El consignatario cancela al recoger' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setPaymentType(option.id)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      paymentType === option.id
                        ? 'border-[var(--ns-primary)] bg-[var(--ns-primary)] text-[var(--ns-primary-fg)] shadow-sm'
                        : 'border-[var(--ns-border)] bg-[var(--ns-surface-alt)] hover:border-[var(--ns-border-strong)]'
                    }`}
                  >
                    <p className="text-[13px] font-semibold">{option.title}</p>
                    <p className={`mt-0.5 text-xs ${paymentType === option.id ? 'opacity-80' : 'text-slate-400'}`}>
                      {option.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {activeRoute && (
            <div className="animate-fade-in mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--ns-border-strong)] bg-[var(--ns-primary-soft)] px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 shrink-0 text-[var(--ns-primary)]" />
                <span>
                  Tarifa:{' '}
                  <strong>Bs {Number(activeRoute.basePrice).toFixed(2)} base</strong> +{' '}
                  <strong>Bs {Number(activeRoute.pricePerKg).toFixed(2)}/kg</strong>
                  {activeRoute.estimatedHours ? ` · ~${activeRoute.estimatedHours} h` : ''}
                </span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-[var(--ns-primary)]">
                <input
                  type="checkbox"
                  checked={autoTariff}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setAutoTariff(checked);
                    if (checked) applyRouteTariffAll();
                  }}
                  className="accent-[var(--ns-primary)]"
                />
                <span>Cálculo automático</span>
              </label>
            </div>
          )}
        </section>

        {/* Paso 2: Personas con guardado y selección previa */}
        <section className="ns-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Paso 2</p>
              <h2 className="display-heading text-xl">Remitente y Consignatario</h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ns-border)] bg-[var(--ns-surface-alt)] px-3 py-1 text-xs font-semibold text-slate-400">
              <Users className="h-3.5 w-3.5 text-[var(--ns-primary)]" />
              {savedCustomers.length} guardados
            </span>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {([
              ['Remitente', sender, setSender, senderResults, 'sender'],
              ['Consignatario', consignee, setConsignee, consigneeResults, 'consignee'],
            ] as const).map(([label, customer, setCustomer, results, type]) => (
              <div key={type} className="ns-panel-alt relative space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">{label}</p>
                  <button
                    type="button"
                    disabled={savingPerson === type}
                    onClick={() => void handleSavePerson(type)}
                    className="ns-btn-outline px-2.5 py-1 text-[11px]"
                    title={`Guardar datos de ${label.toLowerCase()} para futuros envíos`}
                  >
                    {savingPerson === type ? (
                      <Spinner size="sm" />
                    ) : savedBadge === type ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <BookmarkPlus className="h-3.5 w-3.5 text-[var(--ns-primary)]" />
                    )}
                    <span>{savedBadge === type ? 'Guardado' : 'Guardar'}</span>
                  </button>
                </div>

                {/* Selector rápido de cliente guardado */}
                <label className="block text-[11px] font-semibold text-slate-400">
                  Cliente frecuente
                  <select
                    value={customer.id ?? ''}
                    onChange={(event) => selectSavedById(event.target.value, type)}
                    className="ns-input mt-1 py-2 text-xs"
                  >
                    <option value="">Seleccionar guardado…</option>
                    {savedCustomers.map((saved) => (
                      <option key={saved.id} value={saved.id}>
                        {saved.fullName}
                        {saved.ciNit ? ` · C.I. ${saved.ciNit}` : ''}
                        {saved.phone ? ` · ${saved.phone}` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[11px] font-semibold text-slate-400">
                  Nombre completo
                  <input
                    placeholder="Nombre y apellido *"
                    value={customer.fullName}
                    onChange={(event) => {
                      setCustomer({ ...customer, id: undefined, fullName: event.target.value });
                      void search(event.target.value, type);
                    }}
                    className="ns-input mt-1 py-2.5"
                  />
                </label>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="block text-[11px] font-semibold text-slate-400">
                    C.I. / NIT (mín. 6)
                    <input
                      placeholder="Ej. 8472910 *"
                      value={customer.ciNit ?? ''}
                      onChange={(event) => {
                        setCustomer({ ...customer, id: undefined, ciNit: event.target.value });
                        void search(event.target.value, type);
                      }}
                      className="ns-input mt-1 py-2.5"
                    />
                  </label>

                  <label className="block text-[11px] font-semibold text-slate-400">
                    Celular (mín. 8)
                    <input
                      placeholder="Ej. 71234567 *"
                      inputMode="tel"
                      value={customer.phone ?? ''}
                      onChange={(event) => {
                        setCustomer({ ...customer, id: undefined, phone: event.target.value });
                        void search(event.target.value, type);
                      }}
                      className="ns-input mt-1 py-2.5"
                    />
                  </label>
                </div>

                {results.length > 0 && (
                  <div className="ns-panel absolute left-4 right-4 top-full z-20 p-2 shadow-xl">
                    {results.map((result) => (
                      <button
                        type="button"
                        key={result.id}
                        onClick={() => selectCustomer(result, type)}
                        className="block w-full rounded-lg px-2.5 py-2 text-left text-sm transition hover:bg-[var(--ns-primary-soft)]"
                      >
                        <strong className="block">{result.fullName}</strong>
                        <span className="text-xs text-slate-400">
                          {result.ciNit ? `C.I. ${result.ciNit}` : 'Sin C.I.'} · {result.phone ?? 'Sin celular'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Paso 3: Ítems dinámicos sin superposición visual */}
        <section className="ns-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Paso 3</p>
              <h2 className="display-heading text-xl">Paquetes e ítems</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeRoute && (
                <button
                  type="button"
                  onClick={applyRouteTariffAll}
                  className="ns-btn-outline px-3 py-2 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Recalcular</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setItems([...items, emptyItem(autoTariff ? activeRoute : undefined)])}
                className="ns-btn-outline border-[var(--ns-primary)] px-3 py-2 text-xs text-[var(--ns-primary)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Añadir paquete</span>
              </button>
            </div>
          </div>

          <div className="mt-5 hidden grid-cols-[124px_minmax(0,1fr)_130px_172px_40px] gap-3 border-b border-[var(--ns-border)] pb-2 text-[11px] font-semibold text-slate-400 md:grid">
            <span>Cantidad</span>
            <span>Descripción</span>
            <span>Peso (kg)</span>
            <span>Subtotal (Bs)</span>
            <span />
          </div>

          <div className="mt-3 space-y-3">
            {items.map((item, index) => (
              <div
                key={index}
                className="grid items-center gap-3 rounded-xl border border-[var(--ns-border)] p-3 md:grid-cols-[124px_minmax(0,1fr)_130px_172px_40px] md:border-0 md:p-0"
              >
                {/* Selector táctil de cantidad */}
                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-slate-400 md:hidden">
                    Cantidad
                  </span>
                  <div className="ns-input-group">
                    <button
                      type="button"
                      aria-label={`Disminuir cantidad fila ${index + 1}`}
                      onClick={() =>
                        updateItem(index, { quantity: Math.max(1, Number(item.quantity || 1) - 1) })
                      }
                      className="ns-input-addon cursor-pointer border-r transition hover:bg-[var(--ns-primary)] hover:text-[var(--ns-primary-fg)]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      aria-label={`Cantidad fila ${index + 1}`}
                      value={item.quantity}
                      onChange={(event) =>
                        updateItem(index, {
                          quantity: Math.max(1, Math.floor(Number(event.target.value) || 1)),
                        })
                      }
                      className="text-center"
                    />
                    <button
                      type="button"
                      aria-label={`Aumentar cantidad fila ${index + 1}`}
                      onClick={() =>
                        updateItem(index, { quantity: Number(item.quantity || 1) + 1 })
                      }
                      className="ns-input-addon cursor-pointer border-l transition hover:bg-[var(--ns-primary)] hover:text-[var(--ns-primary-fg)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Descripción */}
                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-slate-400 md:hidden">
                    Descripción
                  </span>
                  <input
                    placeholder="Caja, sobre, repuestos…"
                    value={item.description}
                    onChange={(event) => updateItem(index, { description: event.target.value })}
                    className="ns-input"
                  />
                </div>

                {/* Peso */}
                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-slate-400 md:hidden">
                    Peso (kg)
                  </span>
                  <div className="ns-input-group">
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      aria-label={`Peso en kg fila ${index + 1}`}
                      value={item.weightKg || ''}
                      placeholder="0.0"
                      onChange={(event) =>
                        updateItem(index, { weightKg: Math.max(0, Number(event.target.value) || 0) })
                      }
                    />
                    <span className="ns-input-addon border-l">kg</span>
                  </div>
                </div>

                {/* Subtotal */}
                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-slate-400 md:hidden">
                    Subtotal (Bs)
                  </span>
                  <div className="ns-input-group">
                    <span className="ns-input-addon border-r text-[var(--ns-primary)]">Bs</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      aria-label={`Monto en Bs fila ${index + 1}`}
                      value={item.subtotal}
                      onChange={(event) =>
                        updateItem(index, {
                          subtotal: Math.max(0, Number(event.target.value) || 0),
                          manualSubtotal: true,
                        })
                      }
                    />
                    {activeRoute && (
                      <button
                        type="button"
                        title={
                          item.manualSubtotal
                            ? 'Volver al cálculo automático de ruta'
                            : 'Calculado según tarifa de ruta'
                        }
                        onClick={() =>
                          updateItem(index, {
                            manualSubtotal: false,
                            subtotal: calcRouteItemSubtotal(item, activeRoute),
                          })
                        }
                        className={`ns-input-addon cursor-pointer border-l text-[10px] ${
                          item.manualSubtotal ? 'text-amber-500' : 'text-[var(--ns-primary)]'
                        }`}
                      >
                        {item.manualSubtotal ? '↻' : 'Auto'}
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setItems(items.filter((_, itemIndex) => itemIndex !== index))}
                  disabled={items.length === 1}
                  aria-label={`Quitar fila ${index + 1}`}
                  className="flex h-10 w-10 items-center justify-center justify-self-end rounded-lg border border-[var(--ns-border)] text-slate-400 transition hover:border-red-500/50 hover:text-red-500 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Resumen dinámico en tiempo real */}
          <div className="mt-6 grid gap-3 border-t border-[var(--ns-border)] pt-5 sm:grid-cols-3 sm:items-center">
            <div className="ns-panel-alt px-4 py-3">
              <span className="text-[11px] font-semibold text-slate-400">Total bultos</span>
              <p className="display-heading mt-0.5 text-xl">
                {totalUnits} {totalUnits === 1 ? 'paquete' : 'paquetes'}
              </p>
            </div>
            <div className="ns-panel-alt px-4 py-3">
              <span className="text-[11px] font-semibold text-slate-400">Peso acumulado</span>
              <p className="display-heading mt-0.5 text-xl">{totalKg.toFixed(2)} kg</p>
            </div>
            <div className="rounded-xl border border-[var(--ns-primary)] bg-[var(--ns-primary)] px-4 py-3 text-[var(--ns-primary-fg)] sm:text-right">
              <span className="text-[11px] font-semibold opacity-80">Total a cobrar</span>
              <p className="ns-kpi-value mt-0.5 text-[var(--ns-primary-fg)]">
                Bs {total.toFixed(2)}
              </p>
            </div>
          </div>
        </section>

        {message && (
          <p role="alert" className="animate-fade-in rounded-xl border border-red-500/40 bg-red-950/35 p-4 text-sm font-semibold text-red-300">
            {message}
          </p>
        )}
        {notice && (
          <p role="status" className="animate-fade-in rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-sm font-semibold text-emerald-300">
            {notice}
          </p>
        )}

        <button disabled={saving} className="ns-btn-primary w-full py-4 text-base disabled:opacity-50">
          {saving && <Spinner size="sm" />}
          <span>{saving ? 'Registrando encomienda…' : `Emitir guía · Bs ${total.toFixed(2)}`}</span>
        </button>
      </form>

      {/* NOTA: usar <div> en lugar de <aside> evita que @media print (body aside { display: none }) oculte el comprobante */}
      <div className="space-y-4">
        {shipment ? (
          <ThermalTicket shipment={shipment} />
        ) : (
          <div className="ns-panel sticky top-24 space-y-4 p-5">
            <div className="flex items-center justify-between border-b border-[var(--ns-border)] pb-3">
              <div>
                <p className="eyebrow">Vista previa</p>
                <h3 className="display-heading text-lg">Resumen de guía</h3>
              </div>
              <span className="rounded-full border border-[var(--ns-border)] bg-[var(--ns-surface-alt)] px-2.5 py-0.5 text-[11px] font-semibold">
                {paymentType === 'POR_PAGAR' ? 'Por pagar' : 'Pagado en origen'}
              </span>
            </div>

            <div className="ns-panel-alt flex items-center justify-between gap-2 px-3.5 py-3 text-sm font-bold">
              <span>{originBranch?.code ?? 'ORI'}</span>
              <span className="text-xs font-normal text-slate-400">→</span>
              <span>{destinationBranch?.code ?? 'DEST'}</span>
            </div>

            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Remitente</dt>
                <dd className="truncate font-semibold">{sender.fullName || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Consignatario</dt>
                <dd className="truncate font-semibold">{consignee.fullName || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Paquetes / Peso</dt>
                <dd className="font-semibold">{totalUnits} u. · {totalKg.toFixed(1)} kg</dd>
              </div>
              <div className="flex justify-between gap-2 border-t border-[var(--ns-border)] pt-2.5 text-sm">
                <dt className="font-semibold">Total</dt>
                <dd className="font-bold text-[var(--ns-primary)]">Bs {total.toFixed(2)}</dd>
              </div>
            </dl>

            <div className="border-t border-[var(--ns-border)] pt-4 text-center">
              <img
                src="/brand/northstar-truck.png"
                alt="Camión Northstar"
                className="ns-truck-img mx-auto h-28 w-auto object-contain"
              />
              <p className="mt-2 text-xs text-slate-400">
                Al emitir se generará el ticket con QR listo para imprimir.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
