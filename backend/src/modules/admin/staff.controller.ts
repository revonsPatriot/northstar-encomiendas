import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ArrayUnique, IsArray, IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
  PERMISSION_KEYS,
  type PermissionKey,
} from '../../common/permissions/permissions';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/infrastructure/guards/jwt-auth.guard';
import { StaffService } from './staff.service';

class ChangeRoleDto {
  @IsEnum(UserRole)
  role!: UserRole;
}

class SetPermissionsDto {
  @IsArray()
  @ArrayUnique()
  @IsIn(PERMISSION_KEYS, { each: true })
  permissions!: PermissionKey[];
}

class DeactivateDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

class StaffAvatarDto {
  @IsOptional()
  @IsString()
  @MaxLength(350000)
  avatarUrl?: string | null;
}

@Controller('admin/staff')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN_CENTRAL')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list() {
    return this.staff.list();
  }

  @Get('permissions')
  catalog() {
    return this.staff.catalog();
  }

  @Patch(':id/role')
  changeRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeRoleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.staff.changeRole(id, dto.role, request.user.userId);
  }

  @Patch(':id/permissions')
  setPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetPermissionsDto,
  ) {
    return this.staff.setPermissions(id, dto.permissions);
  }

  @Patch(':id/avatar')
  setAvatar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StaffAvatarDto,
  ) {
    return this.staff.setAvatar(id, dto.avatarUrl ?? null);
  }

  @Post(':id/deactivate')
  deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeactivateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.staff.deactivate(id, request.user.userId, dto.reason);
  }

  @Post(':id/reactivate')
  reactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.staff.reactivate(id);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.staff.remove(id, request.user.userId);
  }
}
