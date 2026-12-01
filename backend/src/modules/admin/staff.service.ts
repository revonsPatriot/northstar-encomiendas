import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import {
  PERMISSIONS,
  effectivePermissions,
  permissionCatalog,
  type PermissionKey,
} from '../../common/permissions/permissions';
import { PrismaService } from '../shipments/infrastructure/persistence/prisma.service';

const staffSelect = {
  id: true,
  fullName: true,
  ci: true,
  role: true,
  avatarUrl: true,
  isActive: true,
  permissions: true,
  deactivatedAt: true,
  deactivationReason: true,
  createdAt: true,
  branchId: true,
  branch: { select: { id: true, name: true, code: true } },
  _count: { select: { dispatchedShipments: true, deliveredShipments: true } },
} as const;

type StaffRow = {
  id: string;
  fullName: string;
  ci: string;
  role: UserRole;
  avatarUrl: string | null;
  isActive: boolean;
  permissions: string[];
  deactivatedAt: Date | null;
  deactivationReason: string | null;
  createdAt: Date;
  branchId: string;
  branch: { id: string; name: string; code: string };
  _count: { dispatchedShipments: number; deliveredShipments: number };
};

function toStaffMember(row: StaffRow) {
  return {
    id: row.id,
    fullName: row.fullName,
    ci: row.ci,
    role: row.role,
    avatarUrl: row.avatarUrl,
    isActive: row.isActive,
    branchId: row.branchId,
    branch: row.branch,
    createdAt: row.createdAt,
    deactivatedAt: row.deactivatedAt,
    deactivationReason: row.deactivationReason,
    extraPermissions: row.permissions,
    permissions: effectivePermissions(row.role, row.permissions),
    emitted: row._count.dispatchedShipments,
    delivered: row._count.deliveredShipments,
  };
}

/** Gestión del equipo: ascensos, permisos, bajas y eliminación. */
@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  catalog() {
    return permissionCatalog();
  }

  async list() {
    const rows = await this.prisma.user.findMany({
      orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
      select: staffSelect,
    });
    return rows.map((row) => toStaffMember(row as StaffRow));
  }

  async changeRole(id: string, role: UserRole, actorId: string) {
    if (role === UserRole.CLIENTE) {
      throw new BadRequestException(
        'El rol de personal no puede cambiarse a una cuenta de cliente.',
      );
    }
    const user = await this.findOrFail(id);
    this.assertNotSelf(id, actorId, 'No puedes cambiar tu propio rol.');
    if (user.role === role) {
      throw new BadRequestException('El usuario ya tiene ese rol.');
    }
    if (user.role === UserRole.ADMIN_CENTRAL) {
      await this.assertNotLastAdmin(id);
    }
    return this.save(id, { role });
  }

  async setPermissions(id: string, permissions: PermissionKey[]) {
    await this.findOrFail(id);
    const unique = Array.from(new Set(permissions));
    return this.save(id, { permissions: unique });
  }

  async setAvatar(id: string, rawAvatar: string | null) {
    await this.findOrFail(id);
    const trimmed = rawAvatar?.trim() || null;
    const isSafeDataUrl =
      trimmed !== null &&
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
    const isSafeLocalPath =
      trimmed !== null && /^\/(brand|media)\/[A-Za-z0-9._%\-\s]+$/.test(trimmed);
    if (trimmed && !isSafeDataUrl && !isSafeLocalPath) {
      throw new BadRequestException(
        'Solo se admiten fotografías en formato JPG, PNG o WebP.',
      );
    }
    return this.save(id, { avatarUrl: trimmed });
  }

  async deactivate(id: string, actorId: string, reason?: string) {
    const user = await this.findOrFail(id);
    this.assertNotSelf(id, actorId, 'No puedes darte de baja a ti mismo.');
    if (user.role === UserRole.ADMIN_CENTRAL && user.isActive) {
      await this.assertNotLastAdmin(id);
    }
    return this.save(id, {
      isActive: false,
      deactivatedAt: new Date(),
      deactivationReason: reason?.trim() || 'Baja administrativa',
    });
  }

  async reactivate(id: string) {
    await this.findOrFail(id);
    return this.save(id, {
      isActive: true,
      deactivatedAt: null,
      deactivationReason: null,
    });
  }

  async remove(id: string, actorId: string) {
    const user = await this.findOrFail(id);
    this.assertNotSelf(id, actorId, 'No puedes eliminar tu propio usuario.');
    if (user.role === UserRole.ADMIN_CENTRAL && user.isActive) {
      await this.assertNotLastAdmin(id);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.shipment.updateMany({
        where: { dispatchedByUserId: id },
        data: { dispatchedByUserId: actorId },
      });
      await tx.shipment.updateMany({
        where: { deliveredByUserId: id },
        data: { deliveredByUserId: null },
      });
      await tx.shipmentStatusLog.updateMany({
        where: { changedByUserId: id },
        data: { changedByUserId: actorId },
      });
      await tx.payment.updateMany({
        where: { userId: id },
        data: { userId: actorId },
      });
      await tx.cashClosing.updateMany({
        where: { userId: id },
        data: { userId: actorId },
      });
      await tx.customerActivationCode.updateMany({
        where: { issuedByUserId: id },
        data: { issuedByUserId: null },
      });
      await tx.user.delete({ where: { id } });
    });

    return { deleted: true, deactivated: false };
  }

  private async save(
    id: string,
    data: Parameters<PrismaService['user']['update']>[0]['data'],
  ) {
    const row = await this.prisma.user.update({
      where: { id },
      data,
      select: staffSelect,
    });
    return toStaffMember(row as StaffRow);
  }

  private async findOrFail(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuario no encontrado.');
    return user;
  }

  private assertNotSelf(id: string, actorId: string, message: string) {
    if (id === actorId) throw new BadRequestException(message);
  }

  private async assertNotLastAdmin(excludingId: string) {
    const others = await this.prisma.user.count({
      where: {
        role: UserRole.ADMIN_CENTRAL,
        isActive: true,
        id: { not: excludingId },
      },
    });
    if (others === 0) {
      throw new ConflictException(
        'Debe existir al menos un administrador central activo.',
      );
    }
  }
}

export { PERMISSIONS };
