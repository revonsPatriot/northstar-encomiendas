import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { todayInBolivia } from '../cash/date.util';
import { effectivePermissions } from '../../common/permissions/permissions';
import { PrismaService } from '../shipments/infrastructure/persistence/prisma.service';

export interface TokenPayload {
  userId: string;
  branchId: string | null;
  ci: string;
  fullName: string;
  role: UserRole;
}

export interface AuthenticatedUser extends TokenPayload {
  /** Permisos adicionales concedidos por el administrador (no incluye los del rol). */
  permissions: string[];
}

const SAFE_AVATAR_DATA_URL =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_LOCAL_AVATAR = /^\/(brand|media)\/[A-Za-z0-9._%\-\s]+$/;

function sanitizeAvatar(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (SAFE_AVATAR_DATA_URL.test(trimmed) || SAFE_LOCAL_AVATAR.test(trimmed)) {
    return trimmed;
  }
  throw new BadRequestException(
    'Solo se admiten fotografías en formato JPG, PNG o WebP.',
  );
}

function safeSecretEqual(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

const DUMMY_HASH = bcrypt.hashSync('northstar-dummy-password', 12);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(ci: string, password: string) {
    const normalizedCi = ci.trim();
    const user = await this.prisma.user.findUnique({
      where: { ci: normalizedCi },
    });

    let customer: Awaited<
      ReturnType<PrismaService['customer']['findUnique']>
    > | null = null;
    try {
      customer = await this.prisma.customer.findUnique({
        where: { ciNit: normalizedCi },
      });
    } catch (error: unknown) {
      // Si la migración de cuentas cliente aún no fue aplicada en la BD,
      // permitimos que el personal inicie sesión sin romper con HTTP 500.
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code !== 'P2022' && code !== 'P2021') {
        throw error;
      }
    }

    const [validStaffPassword, validCustomerPassword] = await Promise.all([
      bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH),
      bcrypt.compare(password, customer?.passwordHash ?? DUMMY_HASH),
    ]);

    if (user?.isActive && validStaffPassword) {
      return this.issueSession(user);
    }
    if (customer?.passwordHash && validCustomerPassword) {
      return this.issueCustomerSession(customer);
    }
    throw new UnauthorizedException('C.I. o contraseña incorrectos.');
  }

  async register(input: {
    branchId: string;
    fullName: string;
    ci: string;
    password: string;
    role?: UserRole;
    accessCode?: string;
    avatarUrl?: string;
  }) {
    const role = input.role ?? UserRole.OPERADOR;
    if (role === UserRole.CLIENTE) {
      throw new ForbiddenException(
        'Las cuentas de clientes se activan con un código emitido por una sucursal.',
      );
    }
    const expected = process.env.STAFF_REGISTRATION_CODE;
    if (!safeSecretEqual(input.accessCode, expected)) {
      throw new ForbiddenException(
        'Se requiere un código de autorización interno para registrar personal.',
      );
    }

    const ci = input.ci.trim();
    const avatarUrl = sanitizeAvatar(input.avatarUrl);
    const [existing, branch] = await Promise.all([
      this.prisma.user.findUnique({ where: { ci } }),
      this.prisma.branch.findFirst({
        where: { id: input.branchId, isActive: true },
      }),
    ]);

    if (existing) {
      throw new ConflictException('Ya existe una cuenta registrada con ese C.I.');
    }
    if (!branch) {
      throw new NotFoundException('La sucursal seleccionada no está disponible.');
    }

    const user = await this.prisma.user.create({
      data: {
        branchId: branch.id,
        fullName: input.fullName.trim(),
        ci,
        role,
        avatarUrl,
        passwordHash: await bcrypt.hash(input.password, 12),
      },
    });

    return this.issueSession(user);
  }

  async issueCustomerActivationCode(customerId: string, issuerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, ciNit: true, passwordHash: true },
    });
    if (!customer?.ciNit) {
      throw new NotFoundException('No encontramos un cliente con C.I. registrado.');
    }
    if (customer.passwordHash) {
      throw new ConflictException('Este cliente ya tiene una cuenta activada.');
    }

    const code = String(randomInt(10_000_000, 100_000_000));
    const codeHash = this.hashActivationCode(code);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.customerActivationCode.updateMany({
        where: { customerId: customer.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.customerActivationCode.create({
        data: {
          customerId: customer.id,
          issuedByUserId: issuerId,
          codeHash,
          expiresAt,
        },
      });
    });

    return {
      code,
      expiresAt: expiresAt.toISOString(),
      customer: { id: customer.id, ci: customer.ciNit },
    };
  }

  async registerCustomer(input: {
    ci: string;
    activationCode: string;
    password: string;
  }) {
    const ci = input.ci.trim();
    const codeHash = this.hashActivationCode(input.activationCode.trim());
    const passwordHash = await bcrypt.hash(input.password, 12);
    const customer = await this.prisma.$transaction(async (tx) => {
      const current = await tx.customer.findUnique({ where: { ciNit: ci } });
      const activation = await tx.customerActivationCode.findUnique({
        where: { codeHash },
      });
      const now = new Date();
      if (
        !current ||
        current.passwordHash ||
        !activation ||
        activation.customerId !== current.id ||
        activation.usedAt ||
        activation.expiresAt <= now
      ) {
        throw new UnauthorizedException(
          'El C.I. o el código de activación no son válidos o ya vencieron.',
        );
      }

      const claimed = await tx.customerActivationCode.updateMany({
        where: {
          id: activation.id,
          customerId: current.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        throw new UnauthorizedException(
          'El C.I. o el código de activación no son válidos o ya vencieron.',
        );
      }

      return tx.customer.update({
        where: { id: current.id },
        data: { passwordHash },
      });
    });

    return this.issueCustomerSession(customer);
  }

  private async issueSession(user: {
    id: string;
    branchId: string;
    ci: string;
    fullName: string;
    role: UserRole;
    permissions: string[];
    avatarUrl?: string | null;
  }) {
    const payload: TokenPayload = {
      userId: user.id,
      branchId: user.branchId,
      ci: user.ci,
      fullName: user.fullName,
      role: user.role,
    };

    return {
      accessToken: await this.jwt.signAsync(payload),
      user: {
        id: user.id,
        branchId: user.branchId,
        ci: user.ci,
        fullName: user.fullName,
        role: user.role,
        avatarUrl: user.avatarUrl ?? null,
        permissions: effectivePermissions(user.role, user.permissions),
      },
    };
  }

  async me(userId: string, role: UserRole) {
    if (role === UserRole.CLIENTE) {
      const customer = await this.prisma.customer.findUnique({
        where: { id: userId },
        select: { id: true, ciNit: true, fullName: true, passwordHash: true },
      });
      if (!customer?.ciNit || !customer.passwordHash) {
        throw new UnauthorizedException('La sesión ya no es válida.');
      }
      return {
        id: customer.id,
        branchId: null,
        ci: customer.ciNit,
        fullName: customer.fullName,
        role: UserRole.CLIENTE,
        avatarUrl: null,
        isActive: true,
        branch: null,
        permissions: [],
        extraPermissions: [],
      };
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        branchId: true,
        ci: true,
        fullName: true,
        role: true,
        avatarUrl: true,
        isActive: true,
        permissions: true,
        branch: { select: { name: true, code: true } },
      },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('La sesión ya no es válida.');
    }
    const { permissions, ...profile } = user;
    return {
      ...profile,
      permissions: effectivePermissions(user.role, permissions),
      extraPermissions: permissions,
    };
  }

  async updateAvatar(userId: string, rawAvatar: string | null) {
    const avatarUrl = sanitizeAvatar(rawAvatar);
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
      select: { id: true, avatarUrl: true },
    });
    return updated;
  }

  /** Actividad personal del usuario autenticado (página «Mi cuenta»). */
  async activity(userId: string) {
    const todayStart = new Date(`${todayInBolivia()}T00:00:00.000-04:00`);

    const [emittedToday, emittedTotal, deliveredTotal, collected, recent] =
      await Promise.all([
        this.prisma.shipment.count({
          where: { dispatchedByUserId: userId, createdAt: { gte: todayStart } },
        }),
        this.prisma.shipment.count({ where: { dispatchedByUserId: userId } }),
        this.prisma.shipment.count({ where: { deliveredByUserId: userId } }),
        this.prisma.payment.aggregate({
          _sum: { amount: true },
          where: { userId, createdAt: { gte: todayStart } },
        }),
        this.prisma.shipment.findMany({
          where: { dispatchedByUserId: userId },
          orderBy: { createdAt: 'desc' },
          take: 8,
          select: {
            guideNumber: true,
            status: true,
            totalAmount: true,
            createdAt: true,
            originBranch: { select: { code: true } },
            destinationBranch: { select: { code: true } },
            consignee: { select: { fullName: true } },
          },
        }),
      ]);

    return {
      emittedToday,
      emittedTotal,
      deliveredTotal,
      collectedToday: Number(collected._sum.amount ?? 0),
      recent: recent.map((shipment) => ({
        guideNumber: shipment.guideNumber,
        status: shipment.status,
        totalAmount: Number(shipment.totalAmount),
        createdAt: shipment.createdAt.toISOString(),
        originCode: shipment.originBranch.code,
        destinationCode: shipment.destinationBranch.code,
        consigneeName: shipment.consignee.fullName,
      })),
    };
  }

  async changePassword(
    userId: string,
    role: UserRole,
    currentPassword: string,
    newPassword: string,
  ) {
    const account =
      role === UserRole.CLIENTE
        ? await this.prisma.customer.findUnique({ where: { id: userId } })
        : await this.prisma.user.findUnique({ where: { id: userId } });
    if (
      !account?.passwordHash ||
      !(await bcrypt.compare(currentPassword, account.passwordHash))
    ) {
      throw new UnauthorizedException('La contraseña actual es incorrecta.');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser distinta de la actual.',
      );
    }
    if (role === UserRole.CLIENTE) {
      await this.prisma.customer.update({
        where: { id: userId },
        data: { passwordHash: await bcrypt.hash(newPassword, 12) },
      });
    } else {
      await this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await bcrypt.hash(newPassword, 12) },
      });
    }
    return { ok: true };
  }

  private hashActivationCode(code: string): string {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 16) {
      throw new Error('JWT_SECRET must be configured before activating accounts.');
    }
    return createHmac('sha256', secret).update(code).digest('hex');
  }

  private async issueCustomerSession(customer: {
    id: string;
    ciNit: string | null;
    fullName: string;
  }) {
    if (!customer.ciNit) {
      throw new UnauthorizedException('El cliente no tiene C.I. asociado.');
    }
    const payload: TokenPayload = {
      userId: customer.id,
      branchId: null,
      ci: customer.ciNit,
      fullName: customer.fullName,
      role: UserRole.CLIENTE,
    };
    return {
      accessToken: await this.jwt.signAsync(payload),
      user: {
        id: customer.id,
        branchId: null,
        ci: customer.ciNit,
        fullName: customer.fullName,
        role: UserRole.CLIENTE,
        avatarUrl: null,
        permissions: [],
      },
    };
  }
}
