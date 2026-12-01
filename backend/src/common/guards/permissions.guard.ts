import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSION_KEY } from '../decorators/require-permission.decorator';
import {
  PERMISSIONS,
  hasPermission,
  type PermissionKey,
} from '../permissions/permissions';
import type { AuthenticatedRequest } from '../../modules/auth/infrastructure/guards/jwt-auth.guard';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<PermissionKey | undefined>(
      PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required) return true;

    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (hasPermission(user.role, user.permissions, required)) return true;

    throw new ForbiddenException(
      `No tienes el permiso «${PERMISSIONS[required].label}». Solicítalo al administrador.`,
    );
  }
}
