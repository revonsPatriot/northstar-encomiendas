import type { UserRole } from '@prisma/client';

type Role = UserRole | 'ADMIN_CENTRAL' | 'ENCARGADO_SUCURSAL' | 'OPERADOR';

export interface PermissionDefinition {
  label: string;
  description: string;
  /** Roles que ya incluyen el permiso sin necesidad de una concesión explícita. */
  defaultRoles: Role[];
}

/**
 * Catálogo de permisos finos. El rol define la base y el administrador puede
 * conceder permisos adicionales a cualquier persona del equipo.
 */
export const PERMISSIONS = {
  'shipments.cancel': {
    label: 'Anular guías',
    description: 'Puede anular guías registradas o en tránsito de su sucursal.',
    defaultRoles: ['ADMIN_CENTRAL', 'ENCARGADO_SUCURSAL'],
  },
  'cash.close': {
    label: 'Cerrar caja',
    description: 'Puede registrar el arqueo y cierre diario de caja.',
    defaultRoles: ['ADMIN_CENTRAL', 'ENCARGADO_SUCURSAL'],
  },
  'reports.branch': {
    label: 'Ver reportes de sucursal',
    description: 'Puede consultar y exportar los reportes de envíos de su sucursal.',
    defaultRoles: ['ADMIN_CENTRAL'],
  },
} as const satisfies Record<string, PermissionDefinition>;

export type PermissionKey = keyof typeof PERMISSIONS;

export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

export function isPermissionKey(value: string): value is PermissionKey {
  return (PERMISSION_KEYS as string[]).includes(value);
}

export function hasPermission(
  role: Role,
  extras: readonly string[] | null | undefined,
  key: PermissionKey,
): boolean {
  const defaults: readonly Role[] = PERMISSIONS[key].defaultRoles;
  return defaults.includes(role) || (extras ?? []).includes(key);
}

export function effectivePermissions(
  role: Role,
  extras: readonly string[] | null | undefined,
): PermissionKey[] {
  return PERMISSION_KEYS.filter((key) => hasPermission(role, extras, key));
}

export function permissionCatalog() {
  return PERMISSION_KEYS.map((key) => ({
    key,
    label: PERMISSIONS[key].label,
    description: PERMISSIONS[key].description,
    defaultRoles: [...PERMISSIONS[key].defaultRoles],
  }));
}
