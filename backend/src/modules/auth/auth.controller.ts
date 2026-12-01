import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  AvatarRateLimitGuard,
  LoginRateLimitGuard,
  PasswordRateLimitGuard,
} from '../../common/guards/rate-limit.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './infrastructure/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from './infrastructure/guards/jwt-auth.guard';

class LoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  ci!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  password!: string;
}

class RegisterDto {
  @IsUUID()
  branchId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  fullName!: string;

  @Matches(/^[0-9A-Za-z-]{6,20}$/, {
    message: 'El C.I. debe tener al menos 6 caracteres.',
  })
  ci!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  password!: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  accessCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(350000)
  avatarUrl?: string;
}

class UpdateAvatarDto {
  @IsOptional()
  @IsString()
  @MaxLength(350000)
  avatarUrl?: string | null;
}

class ChangePasswordDto {
  @IsString()
  @MaxLength(100)
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  newPassword!: string;
}

class CustomerRegistrationDto {
  @Matches(/^[0-9A-Za-z-]{6,20}$/, {
    message: 'El C.I. debe tener entre 6 y 20 caracteres.',
  })
  ci!: string;

  @Matches(/^[0-9]{8}$/, {
    message: 'El código de activación debe tener 8 dígitos.',
  })
  activationCode!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  password!: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @UseGuards(LoginRateLimitGuard)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto.ci, dto.password);
  }

  @Post('register')
  @UseGuards(LoginRateLimitGuard)
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('customer/register')
  @UseGuards(LoginRateLimitGuard)
  registerCustomer(@Body() dto: CustomerRegistrationDto) {
    return this.authService.registerCustomer(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return this.authService.me(request.user.userId, request.user.role);
  }

  @Get('me/activity')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_CENTRAL, UserRole.ENCARGADO_SUCURSAL, UserRole.OPERADOR)
  activity(@Req() request: AuthenticatedRequest) {
    return this.authService.activity(request.user.userId);
  }

  @Patch('password')
  @UseGuards(JwtAuthGuard, PasswordRateLimitGuard)
  changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.authService.changePassword(
      request.user.userId,
      request.user.role,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  @Patch('me/avatar')
  @UseGuards(JwtAuthGuard, RolesGuard, AvatarRateLimitGuard)
  @Roles(UserRole.ADMIN_CENTRAL, UserRole.ENCARGADO_SUCURSAL, UserRole.OPERADOR)
  updateAvatar(
    @Body() dto: UpdateAvatarDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.authService.updateAvatar(request.user.userId, dto.avatarUrl ?? null);
  }
}
