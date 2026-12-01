import { useState, type SyntheticEvent } from 'react';
import { ShieldAlert } from 'lucide-react';
import { changePassword } from '../../services/account.service';
import { Spinner } from '../ui/Spinner';

function computeStrength(value: string): { label: string; width: string; color: string } {
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/[0-9]/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  if (score <= 2) return { label: 'Débil', width: 'w-1/3', color: 'bg-red-500 text-red-400' };
  if (score <= 3) return { label: 'Media', width: 'w-2/3', color: 'bg-amber-400 text-amber-400' };
  return { label: 'Fuerte', width: 'w-full', color: 'bg-emerald-500 text-emerald-400' };
}

export default function CustomerSecurityIsland() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  const strength = computeStrength(newPassword);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (!currentPassword.trim()) {
      setMessage({ text: 'Ingresa tu contraseña actual para continuar.', error: true });
      return;
    }
    if (newPassword.length < 8) {
      setMessage({ text: 'La nueva contraseña debe tener al menos 8 caracteres.', error: true });
      return;
    }
    if (newPassword === currentPassword) {
      setMessage({ text: 'La nueva contraseña debe ser diferente a la actual.', error: true });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ text: 'Las nuevas contraseñas no coinciden.', error: true });
      return;
    }

    setSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage({ text: 'Tu contraseña se actualizó correctamente.', error: false });
    } catch (requestError) {
      setMessage({
        text: requestError instanceof Error ? requestError.message : 'No se pudo cambiar la contraseña.',
        error: true,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="ns-panel max-w-xl p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--ns-primary-soft)] text-[var(--ns-primary)]">
          <ShieldAlert className="h-5 w-5" />
        </span>
        <div>
          <h2 className="display-heading text-2xl">Cambia tu contraseña</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-400">
            Usa una contraseña de al menos 8 caracteres, idealmente combinando mayúsculas, números y símbolos.
          </p>
        </div>
      </div>

      <form className="mt-6 space-y-4" noValidate onSubmit={(event) => void submit(event)}>
        <label className="block text-xs font-bold text-slate-300">
          Contraseña actual
          <input
            className="ns-input mt-2"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
        </label>
        <label className="block text-xs font-bold text-slate-300">
          Nueva contraseña
          <input
            className="ns-input mt-2"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
        </label>

        {newPassword.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-slate-400">Nivel de seguridad</span>
              <span className={strength.color.split(' ')[1]}>{strength.label}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--ns-surface-alt)]">
              <div className={`h-full rounded-full transition-all duration-300 ${strength.width} ${strength.color.split(' ')[0]}`} />
            </div>
          </div>
        )}

        <label className="block text-xs font-bold text-slate-300">
          Repite la nueva contraseña
          <input
            className="ns-input mt-2"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />
        </label>
        {message && (
          <p
            role={message.error ? 'alert' : 'status'}
            className={`rounded-lg border p-3 text-sm font-semibold ${message.error
              ? 'border-red-500/30 bg-red-950/30 text-red-300'
              : 'border-emerald-500/30 bg-emerald-950/30 text-emerald-300'
              }`}
          >
            {message.text}
          </p>
        )}
        <button className="ns-btn-primary" type="submit" disabled={saving}>
          {saving && <Spinner size="sm" />}
          {saving ? 'Guardando…' : 'Actualizar contraseña'}
        </button>
      </form>
    </section>
  );
}
