import {
  effectivePermissions,
  hasPermission,
  isPermissionKey,
  permissionCatalog,
} from './permissions';

describe('permissions helpers', () => {
  it('grants default permissions based on role', () => {
    expect(hasPermission('ADMIN_CENTRAL', [], 'reports.branch')).toBe(true);
    expect(hasPermission('ENCARGADO_SUCURSAL', [], 'shipments.cancel')).toBe(true);
    expect(hasPermission('ENCARGADO_SUCURSAL', [], 'reports.branch')).toBe(false);
    expect(hasPermission('OPERADOR', [], 'cash.close')).toBe(false);
  });

  it('merges explicit extra permissions with role defaults without duplicates', () => {
    expect(hasPermission('OPERADOR', ['cash.close'], 'cash.close')).toBe(true);
    expect(
      effectivePermissions('ENCARGADO_SUCURSAL', ['shipments.cancel', 'reports.branch']),
    ).toEqual(['shipments.cancel', 'cash.close', 'reports.branch']);
  });

  it('validates permission keys and returns catalog entries', () => {
    expect(isPermissionKey('reports.branch')).toBe(true);
    expect(isPermissionKey('unknown.perm')).toBe(false);
    expect(permissionCatalog().map((entry) => entry.key)).toEqual([
      'shipments.cancel',
      'cash.close',
      'reports.branch',
    ]);
  });
});
