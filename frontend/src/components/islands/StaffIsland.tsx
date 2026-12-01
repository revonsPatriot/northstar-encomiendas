import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
} from 'lucide-react';
import type {
  AuthUser,
  PermissionDefinition,
  PermissionKey,
  StaffMember,
  UserRole,
} from '../../../../shared/types/shipment.types';
import {
  changeStaffRole,
  deactivateStaff,
  deleteStaff,
  getPermissionCatalog,
  listAdminBranches,
  listStaff,
  reactivateStaff,
  setStaffAvatar,
  setStaffPermissions,
  type AdminBranch,
} from '../../services/admin.service';
import { readAvatarFile } from '../../lib/avatar-helper';
import { getSessionUser } from '../../services/api-client';
import ActionDialog, { type ActionDialogConfig } from '../ui/ActionDialog';
import AvatarBadge from '../ui/AvatarBadge';
import { LoadingBlock, Spinner } from '../ui/Spinner';

const roleLabels: Record<UserRole, string> = {
  OPERADOR: 'Operador',
  ENCARGADO_SUCURSAL: 'Encargado',
  ADMIN_CENTRAL: 'Admin Central',
  CLIENTE: 'Cliente',
};

const roleBadgeStyle: Record<UserRole, string> = {
  ADMIN_CENTRAL: 'border-[var(--ns-primary)] bg-[var(--ns-primary)] text-[var(--ns-primary-fg)]',
  ENCARGADO_SUCURSAL: 'border-[var(--ns-border-strong)] bg-[var(--ns-primary-soft)] text-[var(--ns-text)]',
  OPERADOR: 'border-[var(--ns-border)] bg-[var(--ns-surface-alt)] text-[var(--ns-text-secondary)]',
  CLIENTE: 'border-[var(--ns-border)] bg-[var(--ns-surface-alt)] text-[var(--ns-text-muted)]',
};

const promotionTarget: Partial<Record<UserRole, UserRole>> = {
  OPERADOR: 'ENCARGADO_SUCURSAL',
  ENCARGADO_SUCURSAL: 'ADMIN_CENTRAL',
};

export default function StaffIsland() {
  const me = getSessionUser<AuthUser>();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [branches, setBranches] = useState<AdminBranch[]>([]);
  const [catalog, setCatalog] = useState<PermissionDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [roleFilter, setRoleFilter] = useState<'' | UserRole>('');
  const [branchFilter, setBranchFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<ActionDialogConfig | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [members, permissions, branchList] = await Promise.all([
        listStaff(),
        getPermissionCatalog(),
        listAdminBranches(),
      ]);
      setStaff(members);
      setCatalog(permissions);
      setBranches(branchList);
      setError('');
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo cargar el personal.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (me?.role === 'ADMIN_CENTRAL') {
      void load();
    }
  }, [me?.role, load]);

  const stats = useMemo(() => {
    const active = staff.filter((m) => m.isActive).length;
    const leaders = staff.filter((m) => m.role !== 'OPERADOR' && m.isActive).length;
    return {
      total: staff.length,
      active,
      inactive: staff.length - active,
      leaders,
    };
  }, [staff]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((member) => {
      if (statusFilter === 'active' && !member.isActive) return false;
      if (statusFilter === 'inactive' && member.isActive) return false;
      if (roleFilter && member.role !== roleFilter) return false;
      if (branchFilter && member.branchId !== branchFilter) return false;
      if (!q) return true;
      return (
        member.fullName.toLowerCase().includes(q) ||
        member.ci.toLowerCase().includes(q) ||
        member.branch.name.toLowerCase().includes(q) ||
        member.branch.code.toLowerCase().includes(q)
      );
    });
  }, [staff, search, statusFilter, roleFilter, branchFilter]);

  async function mutate(id: string, action: () => Promise<unknown>, okText: string) {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(okText);
      await load();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo completar la operación.',
      );
    } finally {
      setBusyId(null);
    }
  }

  function togglePermission(member: StaffMember, key: PermissionKey) {
    const current = new Set(member.extraPermissions);
    if (current.has(key)) current.delete(key);
    else current.add(key);
    void mutate(
      member.id,
      () => setStaffPermissions(member.id, Array.from(current)),
      `Permisos de ${member.fullName} actualizados.`,
    );
  }

  function handleDeactivate(member: StaffMember) {
    setDialog({
      mode: 'prompt',
      eyebrow: 'Baja temporal',
      title: `Dar de baja a ${member.fullName}`,
      description: `Se suspenderá el acceso de C.I. ${member.ci}. Podrás reactivarlo cuando lo necesites.`,
      inputLabel: 'Motivo (opcional)',
      inputPlaceholder: 'Ej. Fin de contrato / traslado',
      initialValue: 'Baja administrativa',
      danger: true,
      confirmLabel: 'Confirmar baja',
      onConfirm: async (reason) => {
        await mutate(
          member.id,
          () => deactivateStaff(member.id, reason || undefined),
          `${member.fullName} fue dado de baja.`,
        );
      },
    });
  }

  function handleDelete(member: StaffMember) {
    setDialog({
      mode: 'confirm',
      eyebrow: 'Eliminación definitiva',
      title: `¿Eliminar a ${member.fullName} de la base de datos?`,
      description: `Se borrará permanentemente la cuenta C.I. ${member.ci} de PostgreSQL. Las encomiendas y movimientos históricos se conservarán intactos.`,
      danger: true,
      confirmLabel: 'Eliminar definitivamente',
      onConfirm: async () => {
        setBusyId(member.id);
        setError('');
        setNotice('');
        try {
          await deleteStaff(member.id);
          setNotice(`${member.fullName} fue eliminado permanentemente de la base de datos.`);
          await load();
        } catch (requestError) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'No se pudo eliminar al usuario.',
          );
        } finally {
          setBusyId(null);
        }
      },
    });
  }

  if (me?.role !== 'ADMIN_CENTRAL') {
    return (
      <div className="ns-panel p-6 text-sm text-slate-400">
        Acceso restringido al Administrador Central.
      </div>
    );
  }

  return (
    <div className="animate-fade-up space-y-5">
      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Personal total', stats.total, 'Registrados'],
          ['Activos', stats.active, 'Acceso vigente'],
          ['De baja', stats.inactive, 'Suspendidos'],
          ['Supervisión', stats.leaders, 'Encargados y Admin'],
        ].map(([label, val, hint]) => (
          <div key={String(label)} className="ns-panel p-4 sm:p-5">
            <p className="eyebrow">{label}</p>
            <p className="ns-kpi-value mt-1">{val}</p>
            <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
          </div>
        ))}
      </div>

      {/* Barra de filtros */}
      <div className="ns-panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Todos'],
              ['active', 'Activos'],
              ['inactive', 'De baja'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                statusFilter === id
                  ? 'border-[var(--ns-primary)] bg-[var(--ns-primary)] text-[var(--ns-primary-fg)]'
                  : 'border-[var(--ns-border)] text-slate-400 hover:border-[var(--ns-primary)] hover:text-[var(--ns-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          <div className="relative flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nombre, C.I. o sede…"
              className="ns-input w-full py-2 pl-9 text-xs sm:w-56"
            />
          </div>

          <select
            value={branchFilter}
            onChange={(event) => setBranchFilter(event.target.value)}
            aria-label="Filtrar por sede"
            className="ns-input w-full py-2 text-xs sm:w-48"
          >
            <option value="">Todas las sedes</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.code} · {branch.name}
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value as '' | UserRole)}
            aria-label="Filtrar por rol"
            className="ns-input w-full py-2 text-xs sm:w-48"
          >
            <option value="">Todos los roles</option>
            <option value="OPERADOR">Operador</option>
            <option value="ENCARGADO_SUCURSAL">Encargado</option>
            <option value="ADMIN_CENTRAL">Admin Central</option>
          </select>

          <button
            type="button"
            onClick={() => void load()}
            className="ns-btn-outline px-3 py-2 text-xs"
            title="Actualizar lista"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <a href="/panel/administracion" className="ns-btn-outline px-3.5 py-2 text-xs">
            <span>Administración</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-500/30 bg-red-950/30 p-3.5 text-sm font-semibold text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3.5 text-sm font-semibold text-emerald-300">
          {notice}
        </p>
      )}

      {loading && staff.length === 0 ? (
        <LoadingBlock label="Cargando personal…" />
      ) : filtered.length === 0 ? (
        <div className="ns-panel p-10 text-center text-sm text-slate-500">
          No hay personal que coincida con los filtros seleccionados.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((member) => {
            const isSelf = me?.id === member.id;
            const isBusy = busyId === member.id;
            const nextRole = promotionTarget[member.role];
            const isOpen = expandedId === member.id;
            const grantedCount = catalog.filter(
              (perm) =>
                perm.defaultRoles.includes(member.role) ||
                member.extraPermissions.includes(perm.key),
            ).length;

            return (
              <article
                key={member.id}
                className={`ns-panel overflow-hidden transition ${
                  !member.isActive ? 'border-red-500/30 opacity-85' : ''
                }`}
              >
                {/* Fila principal limpia y ordenada */}
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex flex-col items-center gap-1">
                      <AvatarBadge name={member.fullName} avatarUrl={member.avatarUrl} size="md" />
                      <label className="cursor-pointer text-[10px] font-semibold text-[var(--ns-primary)] hover:underline">
                        Foto
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isBusy}
                          className="sr-only"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            void mutate(
                              member.id,
                              async () => {
                                const dataUrl = await readAvatarFile(file);
                                await setStaffAvatar(member.id, dataUrl);
                              },
                              `Foto de perfil de ${member.fullName} actualizada.`,
                            );
                          }}
                        />
                      </label>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="display-heading truncate text-lg sm:text-xl">{member.fullName}</h2>
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleBadgeStyle[member.role]}`}>
                          {roleLabels[member.role]}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            member.isActive
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-500'
                              : 'border-red-500/35 bg-red-500/10 text-red-500'
                          }`}
                        >
                          {member.isActive ? 'Activo' : 'De baja'}
                        </span>
                        {isSelf && (
                          <span className="rounded-full border border-[var(--ns-border-strong)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ns-primary)]">
                            Tú
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        C.I. <strong className="font-semibold tabular-nums">{member.ci}</strong> · {member.branch.code} ({member.branch.name}) · {member.emitted} emitidas · {member.delivered} entregas
                      </p>
                      {!member.isActive && member.deactivationReason && (
                        <p className="mt-0.5 text-xs font-medium text-red-400">
                          Motivo: {member.deactivationReason}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Controles rápidos de rol y despliegue de permisos */}
                  <div className="flex w-full flex-wrap items-center justify-end gap-2 lg:w-auto">
                    <select
                      aria-label={`Rol de ${member.fullName}`}
                      value={member.role}
                      disabled={isSelf || isBusy}
                      onChange={(event) =>
                        void mutate(
                          member.id,
                          () => changeStaffRole(member.id, event.target.value as UserRole),
                          `Rol de ${member.fullName} actualizado a ${roleLabels[event.target.value as UserRole]}.`,
                        )
                      }
                      className="ns-input w-full py-2 text-xs font-semibold sm:w-48 disabled:opacity-50"
                    >
                      <option value="OPERADOR">Operador</option>
                      <option value="ENCARGADO_SUCURSAL">Encargado</option>
                      <option value="ADMIN_CENTRAL">Admin Central</option>
                    </select>

                    {nextRole && member.isActive && !isSelf && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void mutate(
                            member.id,
                            () => changeStaffRole(member.id, nextRole),
                            `${member.fullName} promovido a ${roleLabels[nextRole]}.`,
                          )
                        }
                        className="ns-btn-outline px-3 py-2 text-xs disabled:opacity-40"
                      >
                        {isBusy && <Spinner size="sm" />}
                        <span>Promover</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : member.id)}
                      aria-expanded={isOpen}
                      className="ns-btn-outline px-3 py-2 text-xs"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Permisos ({grantedCount}/{catalog.length})</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Panel desplegable de permisos y acciones de cuenta */}
                {isOpen && (
                  <div className="animate-fade-in border-t border-[var(--ns-border)] bg-[var(--ns-surface-alt)] p-4 sm:p-5">
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {catalog.map((perm) => {
                        const byRole = perm.defaultRoles.includes(member.role);
                        const granted = byRole || member.extraPermissions.includes(perm.key);
                        const disabled = byRole || isBusy || !member.isActive;
                        return (
                          <button
                            key={perm.key}
                            type="button"
                            disabled={disabled}
                            onClick={() => togglePermission(member, perm.key)}
                            className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                              granted
                                ? 'border-[var(--ns-primary)] bg-[var(--ns-surface)]'
                                : 'border-[var(--ns-border)] bg-[var(--ns-surface)]/70 hover:border-[var(--ns-border-strong)]'
                            } ${disabled ? 'cursor-default opacity-75' : 'cursor-pointer'}`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold">
                                {perm.label}
                                {byRole && (
                                  <span className="ml-1.5 rounded bg-[var(--ns-primary-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ns-primary)]">
                                    Por rol
                                  </span>
                                )}
                              </p>
                              <p className="mt-1 text-[11px] leading-snug text-slate-400">
                                {perm.description}
                              </p>
                            </div>
                            <span
                              className={`mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                                granted ? 'bg-[var(--ns-primary)]' : 'bg-slate-400/40'
                              }`}
                            >
                              <span
                                className={`h-4 w-4 rounded-full bg-[var(--ns-primary-fg)] shadow transition-transform ${
                                  granted ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {!isSelf && (
                      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--ns-border)] pt-4">
                        {member.isActive ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeactivate(member)}
                            className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 px-3.5 py-2 text-xs font-semibold text-amber-500 hover:bg-amber-500/10 disabled:opacity-40"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            <span>Dar de baja</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void mutate(
                                member.id,
                                () => reactivateStaff(member.id),
                                `${member.fullName} reactivado.`,
                              )
                            }
                            className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 px-3.5 py-2 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/10 disabled:opacity-40"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>Reactivar</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(member)}
                          className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-500 hover:text-white disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Eliminar de la BD</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      <ActionDialog config={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}
