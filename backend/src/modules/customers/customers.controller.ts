import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthService } from '../auth/auth.service';
import { JwtAuthGuard } from '../auth/infrastructure/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/infrastructure/guards/jwt-auth.guard';
import { PrismaService } from '../shipments/infrastructure/persistence/prisma.service';

class SaveCustomerDto {
  @Matches(/^[0-9A-Za-z-]{6,20}$/, {
    message: 'El C.I. / NIT debe tener al menos 6 caracteres.',
  })
  ciNit!: string;

  @IsString()
  @MinLength(2, { message: 'El nombre completo debe tener al menos 2 caracteres.' })
  @MaxLength(120)
  fullName!: string;

  @Matches(/^[0-9+\-\s]{8,20}$/, {
    message: 'El número de teléfono debe tener al menos 8 dígitos.',
  })
  phone!: string;
}

const customerSelect = {
  id: true,
  ciNit: true,
  fullName: true,
  phone: true,
  isCorporateAccount: true,
} as const;

@Controller('customers')
export class CustomersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_CENTRAL, UserRole.ENCARGADO_SUCURSAL, UserRole.OPERADOR)
  list(@Query('q') query?: string) {
    const q = query?.trim();
    return this.prisma.customer.findMany({
      where: q
        ? {
            OR: [
              { ciNit: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q, mode: 'insensitive' } },
              { fullName: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { fullName: 'asc' },
      take: 100,
      select: customerSelect,
    });
  }

  @Get('search')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_CENTRAL, UserRole.ENCARGADO_SUCURSAL, UserRole.OPERADOR)
  search(@Query('q') query?: string) {
    const q = query?.trim();
    if (!q) {
      return [];
    }

    return this.prisma.customer.findMany({
      where: {
        OR: [
          { ciNit: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q, mode: 'insensitive' } },
          { fullName: { contains: q, mode: 'insensitive' } },
        ],
      },
      orderBy: { fullName: 'asc' },
      take: 10,
      select: customerSelect,
    });
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_CENTRAL, UserRole.ENCARGADO_SUCURSAL, UserRole.OPERADOR)
  async save(@Body() dto: SaveCustomerDto) {
    const ciNit = dto.ciNit.trim();
    const phone = dto.phone.replace(/\s+/g, '').trim();
    const fullName = dto.fullName.trim();

    if (phone.replace(/\D/g, '').length < 8) {
      throw new BadRequestException(
        'El número de teléfono debe contener al menos 8 dígitos.',
      );
    }

    const [byCi, byPhone] = await Promise.all([
      this.prisma.customer.findUnique({ where: { ciNit } }),
      this.prisma.customer.findUnique({ where: { phone } }),
    ]);

    if (byCi && byPhone && byCi.id !== byPhone.id) {
      throw new ConflictException(
        'El número de teléfono ya está registrado con otro C.I. distinto.',
      );
    }
    if (!byCi && byPhone) {
      throw new ConflictException(
        'Ese número de teléfono ya pertenece a otra persona registrada.',
      );
    }

    if (byCi) {
      return this.prisma.customer.update({
        where: { id: byCi.id },
        data: { fullName, phone },
        select: customerSelect,
      });
    }

    return this.prisma.customer.create({
      data: { ciNit, fullName, phone },
      select: customerSelect,
    });
  }

  @Post(':customerId/activation-code')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_CENTRAL, UserRole.ENCARGADO_SUCURSAL, UserRole.OPERADOR)
  issueActivationCode(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.authService.issueCustomerActivationCode(
      customerId,
      request.user.userId,
    );
  }

  @Get('me/shipments')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CLIENTE)
  async listMyShipments(@Req() request: AuthenticatedRequest) {
    const shipments = await this.prisma.shipment.findMany({
      where: {
        OR: [
          { senderId: request.user.userId },
          { consigneeId: request.user.userId },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        guideNumber: true,
        status: true,
        createdAt: true,
        arrivedAt: true,
        deliveredAt: true,
        senderId: true,
        consigneeId: true,
        originBranch: { select: { name: true, department: true } },
        destinationBranch: { select: { name: true, department: true } },
      },
    });

    return shipments.map((shipment) => ({
      guideNumber: shipment.guideNumber,
      status: shipment.status,
      createdAt: shipment.createdAt.toISOString(),
      arrivedAt: shipment.arrivedAt?.toISOString() ?? null,
      deliveredAt: shipment.deliveredAt?.toISOString() ?? null,
      originBranch: shipment.originBranch,
      destinationBranch: shipment.destinationBranch,
      sentByYou: shipment.senderId === request.user.userId,
      receivedByYou: shipment.consigneeId === request.user.userId,
    }));
  }

}
