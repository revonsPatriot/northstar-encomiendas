import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { RequirePermission } from '../../../common/decorators/require-permission.decorator';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { todayInBolivia } from '../../cash/date.util';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../../auth/infrastructure/guards/jwt-auth.guard';
import { ReportQueryDto } from '../dtos/report-query.dto';
import { ReportsService } from './reports.service';

/** Reportes de sucursal: el administrador ve todo; los demás solo su sucursal. */
@Controller('reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('reports.branch')
export class BranchReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  getReport(@Query() query: ReportQueryDto, @Req() request: AuthenticatedRequest) {
    const isAdmin = request.user.role === UserRole.ADMIN_CENTRAL;
    if (request.user.role === UserRole.CLIENTE) {
      throw new ForbiddenException('Los reportes son exclusivos del personal.');
    }
    const branchId = isAdmin
      ? query.branchId
      : request.user.branchId ?? undefined;
    if (!isAdmin && !branchId) {
      throw new ForbiddenException('Tu cuenta no tiene una sucursal asignada.');
    }
    return this.reports.getReport(
      query.period ?? 'day',
      query.date ?? todayInBolivia(),
      branchId,
    );
  }
}
