import { useState, type SyntheticEvent } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import type { Customer } from '../../../../shared/types/shipment.types';
import { issueCustomerActivationCode } from '../../services/admin.service';
import { searchCustomers } from '../../services/shipment.service';

export default function CustomerAccessIsland() {
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [verified, setVerified] = useState(false);
  const [activation, setActivation] = useState<{ code: string; expiresAt: string } | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function findCustomers(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setSelected(null);
    setActivation(null);
    if (query.trim().length < 3) {
      setMessage('Escribe al menos 3 caracteres para buscar un cliente.');
      return;
    }
    setLoading(true);
    try {
      setCustomers(await searchCustomers(query.trim()));
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'No se pudo buscar el cliente.');
    } finally {
      setLoading(false);
    }
  }

  async function issueCode() {
    if (!selected?.id || !verified) return;
    setMessage('');
    setLoading(true);
    try {
      const result = await issueCustomerActivationCode(selected.id);
      setActivation({ code: result.code, expiresAt: result.expiresAt });
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'No se pudo emitir el código.');
    } finally {
      setLoading(false);
    }
  }

  async function copyCode() {
    if (!activation) return;
    try {
      await navigator.clipboard.writeText(activation.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setMessage('No se pudo copiar automáticamente. Selecciona el código para copiarlo.');
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.72fr)]">
      <section className="ns-panel p-5 sm:p-7">
        <h2 className="display-heading text-2xl">Busca el registro del cliente</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
          Emite un código solo después de comprobar presencialmente la identidad del cliente.
          El código permite vincular de forma segura su historial por C.I.
        </p>
        <form className="mt-5 flex flex-col gap-2.5 sm:flex-row" noValidate onSubmit={(event) => void findCustomers(event)}>
          <input
            className="ns-input flex-1"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nombre, C.I. o teléfono"
            aria-label="Buscar cliente"
          />
          <button className="ns-btn-primary inline-flex items-center justify-center gap-2" disabled={loading}>
            <Search className="h-4 w-4" />
            {loading ? 'Buscando…' : 'Buscar'}
          </button>
        </form>

        {message && (
          <p role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-sm font-semibold text-red-300">{message}</p>
        )}

        {customers.length > 0 && (
          <ul className="mt-5 divide-y divide-[var(--ns-border)] border-y border-[var(--ns-border)]">
            {customers.map((customer) => (
              <li key={customer.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-bold">{customer.fullName}</p>
                  <p className="mt-0.5 text-xs text-slate-400">C.I. {customer.ciNit} · {customer.phone || 'Sin teléfono'}</p>
                </div>
                <button
                  type="button"
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${selected?.id === customer.id
                    ? 'border-[var(--ns-primary)] bg-[var(--ns-primary-soft)] text-[var(--ns-primary)]'
                    : 'border-[var(--ns-border)] text-slate-400 hover:border-[var(--ns-primary)] hover:text-[var(--ns-text)]'
                    }`}
                  onClick={() => {
                    setSelected(customer);
                    setVerified(false);
                    setActivation(null);
                  }}
                >
                  {selected?.id === customer.id ? 'Seleccionado' : 'Seleccionar'}
                </button>
              </li>
            ))}
          </ul>
        )}

        {!loading && query.trim().length >= 3 && customers.length === 0 && !message && (
          <p className="mt-5 text-sm text-slate-400">No encontramos clientes con esos datos.</p>
        )}
      </section>

      <aside className="ns-panel self-start p-5 sm:p-7">
        <h2 className="display-heading text-xl">Verificación de identidad</h2>
        {selected ? (
          <>
            <p className="mt-3 text-sm font-bold">{selected.fullName}</p>
            <p className="font-mono text-xs text-slate-400">C.I. {selected.ciNit}</p>
            <label className="ns-panel-alt mt-5 flex cursor-pointer gap-3 p-3.5 text-xs leading-relaxed">
              <input
                type="checkbox"
                className="mt-0.5 accent-[var(--ns-primary)]"
                checked={verified}
                onChange={(event) => setVerified(event.target.checked)}
              />
              Confirmo que cotejé la C.I. original con la persona presente.
            </label>
            <button type="button" className="ns-btn-primary mt-4 w-full" disabled={!verified || loading} onClick={() => void issueCode()}>
              {loading ? 'Emitiendo…' : 'Emitir código de activación'}
            </button>
          </>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-slate-400">Selecciona un registro para continuar.</p>
        )}

        {activation && (
          <div className="mt-5 rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-4">
            <p className="text-xs font-bold text-emerald-300">Código de un solo uso · 15 minutos</p>
            <div className="mt-3 flex items-center gap-2">
              <code className="flex-1 select-all text-2xl font-bold tracking-[0.2em] text-white">{activation.code}</code>
              <button type="button" onClick={() => void copyCode()} className="border border-white/15 p-2 text-slate-300 hover:text-white" aria-label="Copiar código">
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Vence {new Date(activation.expiresAt).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}. Entrégalo únicamente al cliente verificado.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
