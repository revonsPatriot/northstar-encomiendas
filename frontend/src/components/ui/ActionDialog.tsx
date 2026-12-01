import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Spinner } from './Spinner';

export interface ActionDialogConfig {
  mode: 'confirm' | 'prompt';
  title: string;
  eyebrow?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  inputLabel?: string;
  inputPlaceholder?: string;
  inputType?: 'text' | 'password';
  initialValue?: string;
  minLength?: number;
  required?: boolean;
  onConfirm: (value: string) => Promise<void> | void;
}

interface ActionDialogProps {
  config: ActionDialogConfig | null;
  onClose: () => void;
}

export default function ActionDialog({ config, onClose }: ActionDialogProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!config) return;
    setValue(config.initialValue ?? '');
    setError('');
    setBusy(false);

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [config, busy, onClose]);

  if (!config) return null;

  async function handleSubmit(event: { preventDefault(): void }) {
    event.preventDefault();
    if (!config) return;

    if (config.mode === 'prompt') {
      const trimmed = value.trim();
      const min = config.minLength ?? 0;
      if ((config.required ?? false) && !trimmed) {
        setError('Por favor, completa este campo antes de continuar.');
        return;
      }
      if (min > 0 && trimmed.length < min) {
        setError(`Ingresa al menos ${min} caracteres para continuar.`);
        return;
      }
    }

    setBusy(true);
    setError('');
    try {
      await config.onConfirm(value.trim());
      onClose();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No pudimos completar esta operación.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ns-dialog-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        className="ns-panel animate-fade-up w-full max-w-md p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-start gap-3">
            {config.danger && (
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border border-red-500/40 bg-red-500/10 text-red-400">
                <AlertTriangle className="h-4 w-4" />
              </span>
            )}
            <div>
              <p className="eyebrow">{config.eyebrow ?? 'Confirmación de acción'}</p>
              <h2 id="ns-dialog-title" className="display-heading mt-1 text-xl sm:text-2xl">
                {config.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="text-slate-400 hover:text-white disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {config.description && (
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            {config.description}
          </p>
        )}

        {config.mode === 'prompt' && (
          <label className="mt-4 block text-xs font-extrabold uppercase tracking-[0.14em] text-slate-400">
            {config.inputLabel ?? 'Detalle'}
            <input
              autoFocus
              type={config.inputType ?? 'text'}
              value={value}
              placeholder={config.inputPlaceholder ?? ''}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError('');
              }}
              className="ns-input mt-2 py-3"
            />
          </label>
        )}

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
            disabled={busy}
            onClick={onClose}
            className="ns-btn-outline px-4 py-2.5 text-xs disabled:opacity-40"
          >
            {config.cancelLabel ?? 'Cancelar'}
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`px-5 py-2.5 text-xs font-extrabold uppercase tracking-[0.14em] disabled:opacity-50 ${
              config.danger
                ? 'inline-flex items-center justify-center gap-2 border border-red-500 bg-red-600 text-white hover:bg-red-500'
                : 'ns-btn-primary'
            }`}
          >
            {busy && <Spinner size="sm" />}
            <span>{busy ? 'Procesando…' : (config.confirmLabel ?? 'Confirmar')}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
