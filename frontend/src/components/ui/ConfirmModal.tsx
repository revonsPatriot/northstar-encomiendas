import { useEffect, useRef, useState } from 'react';
import { Spinner } from './Spinner';

interface ConfirmModalProps {
  guideNumber: string;
  isOpen: boolean;
  requiresPayment: boolean;
  onClose: () => void;
  onConfirm: (receiverCi: string, payOnDelivery: boolean, notes: string) => Promise<void>;
}

export default function ConfirmModal({
  guideNumber,
  isOpen,
  requiresPayment,
  onClose,
  onConfirm,
}: ConfirmModalProps) {
  const [receiverCi, setReceiverCi] = useState('');
  const [notes, setNotes] = useState('');
  const [payOnDelivery, setPayOnDelivery] = useState(requiresPayment);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const ciInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPayOnDelivery(requiresPayment);
      setError('');
    }
  }, [isOpen, requiresPayment]);

  if (!isOpen) return null;

  async function submit(event: { preventDefault(): void }) {
    event.preventDefault();
    const cleanCi = receiverCi.trim();
    if (!cleanCi) {
      setError('Ingresa el número de C.I. de la persona que recoge la encomienda.');
      ciInputRef.current?.focus();
      return;
    }
    if (cleanCi.length < 6) {
      setError('La cédula de identidad debe tener al menos 6 caracteres.');
      ciInputRef.current?.focus();
      return;
    }
    if (requiresPayment && !payOnDelivery) {
      setError('Debes marcar el cobro en destino (POR PAGAR) antes de entregar la guía.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onConfirm(cleanCi, payOnDelivery, notes.trim());
      setReceiverCi('');
      setNotes('');
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo confirmar la entrega en este momento.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <form
        noValidate
        onSubmit={submit}
        className="ns-panel animate-fade-up w-full max-w-md p-6 shadow-2xl"
      >
        <p className="eyebrow">Confirmar entrega</p>
        <h2 className="display-heading mt-2 text-2xl sm:text-3xl">Guía #{guideNumber}</h2>
        <p className="mt-1 text-xs text-slate-400">
          Verifica la identidad del destinatario para cerrar el envío.
        </p>

        <label className="mt-5 block text-xs font-extrabold uppercase tracking-[0.14em] text-slate-400">
          C.I. de quien recoge
          <input
            ref={ciInputRef}
            autoFocus
            value={receiverCi}
            placeholder="Ej. 8472910"
            onChange={(event) => {
              setReceiverCi(event.target.value);
              if (error) setError('');
            }}
            className="ns-input mt-2 py-3"
          />
        </label>

        {requiresPayment && (
          <label className="mt-4 flex cursor-pointer items-center gap-3 border border-red-500/40 bg-red-500/10 p-3.5 text-sm font-semibold text-red-400">
            <input
              type="checkbox"
              checked={payOnDelivery}
              onChange={(event) => {
                setPayOnDelivery(event.target.checked);
                if (error) setError('');
              }}
              className="accent-[#0077ff]"
            />
            <span>Confirmar el cobro de esta encomienda POR PAGAR</span>
          </label>
        )}

        <label className="mt-4 block text-xs font-extrabold uppercase tracking-[0.14em] text-slate-400">
          Notas (opcional)
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={3}
            placeholder="Ej. Entregado en ventanilla en buen estado"
            className="ns-input mt-2 py-2.5"
          />
        </label>

        {error && (
          <p
            role="alert"
            className="animate-fade-in mt-4 border border-red-500/40 bg-red-950/35 p-3 text-xs font-bold text-red-300"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="ns-btn-outline px-4 py-2.5 text-xs disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="ns-btn-primary px-5 py-2.5 text-xs disabled:opacity-50"
          >
            {saving && <Spinner size="sm" />}
            <span>{saving ? 'Confirmando…' : 'Confirmar entrega →'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
