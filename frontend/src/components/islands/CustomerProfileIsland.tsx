import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { AccountProfile } from '../../../../shared/types/shipment.types';
import { getAccountProfile } from '../../services/account.service';
import { LoadingBlock } from '../ui/Spinner';

export default function CustomerProfileIsland() {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void getAccountProfile()
      .then(setProfile)
      .catch((requestError: unknown) => {
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'No pudimos cargar tus datos.',
        );
      });
  }, []);

  if (error) {
    return (
      <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/30 p-4 text-sm font-semibold text-red-300">
        {error}
      </p>
    );
  }
  if (!profile) return <LoadingBlock label="Cargando tu perfil…" />;

  return (
    <section className="ns-panel max-w-2xl p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="display-heading text-2xl">Datos de tu cuenta</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
            Tus envíos se asocian de forma privada usando la C.I. verificada presencialmente en sucursal.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          Identidad verificada
        </span>
      </div>

      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="ns-panel-alt p-4">
          <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Nombre completo</dt>
          <dd className="mt-1.5 text-sm font-bold">{profile.fullName}</dd>
        </div>
        <div className="ns-panel-alt p-4">
          <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Cédula de identidad</dt>
          <dd className="mt-1.5 font-mono text-sm font-bold">{profile.ci}</dd>
        </div>
      </dl>
    </section>
  );
}
