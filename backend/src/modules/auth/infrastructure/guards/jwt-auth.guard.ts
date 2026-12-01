import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../../../shipments/infrastructure/persistence/prisma.service';
import type { AuthenticatedUser, TokenPayload } from '../../auth.service';

export type AuthenticatedRequest = Request & { user: AuthenticatedUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith('Bearer ')
      ? authorization.slice(7)
      : undefined;

    if (!token) {
      throw new UnauthorizedException('Se requiere un token Bearer.');
    }

    let payload: TokenPayload;
    try {
      payload = await this.jwt.verifyAsync<TokenPayload>(token);
    } catch {
      throw new UnauthorizedException('El token es inválido o expiró.');
    }

    if (payload.role === UserRole.CLIENTE) {
      const customer = await this.prisma.customer.findUnique({
        where: { id: payload.userId },
        select: { id: true, ciNit: true, fullName: true, passwordHash: true },
      });
      if (!customer?.ciNit || !customer.passwordHash) {
        throw new UnauthorizedException('La cuenta de cliente ya no es válida.');
      }
      request.user = {
        ...payload,
        ci: customer.ciNit,
        fullName: customer.fullName,
        branchId: null,
        role: UserRole.CLIENTE,
        permissions: [],
      };
      return true;
    }

    const current = await this.prisma.user.findUnique({
      where: { id: payload.userId },
      select: { isActive: true, role: true, branchId: true, permissions: true },
    });
    if (!current || !current.isActive) {
      throw new UnauthorizedException('Tu cuenta fue dada de baja o ya no existe.');
    }
    if (current.role === UserRole.CLIENTE) {
      throw new UnauthorizedException('El token no corresponde a una cuenta válida.');
    }

    request.user = {
      ...payload,
      role: current.role,
      branchId: current.branchId,
      permissions: current.permissions,
    };
    return true;
  }
}
