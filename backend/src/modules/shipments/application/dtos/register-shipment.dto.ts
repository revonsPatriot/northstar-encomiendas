import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaymentType } from '../../domain/entities/shipment.entity';

class CustomerDto {
  @IsOptional()
  @ValidateIf((o: CustomerDto) => Boolean(o.ciNit && o.ciNit.trim().length > 0))
  @Matches(/^[0-9A-Za-z-]{6,20}$/, {
    message: 'El C.I. / NIT debe tener al menos 6 caracteres.',
  })
  ciNit?: string;

  @IsString()
  @MinLength(2, { message: 'El nombre completo debe tener al menos 2 caracteres.' })
  @MaxLength(120)
  fullName!: string;

  @IsOptional()
  @ValidateIf((o: CustomerDto) => Boolean(o.phone && o.phone.trim().length > 0))
  @Matches(/^[0-9+\-\s]{8,20}$/, {
    message: 'El número de teléfono debe tener al menos 8 dígitos.',
  })
  phone?: string;
}

class ShipmentItemDto {
  @IsInt()
  @Min(1)
  @Max(10000)
  quantity!: number;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  description!: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  weightKg?: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000000)
  subtotal!: number;
}

export class RegisterShipmentDto {
  @IsUUID()
  originBranchId!: string;

  @IsUUID()
  destinationBranchId!: string;

  @ValidateNested()
  @Type(() => CustomerDto)
  sender!: CustomerDto;

  @ValidateNested()
  @Type(() => CustomerDto)
  consignee!: CustomerDto;

  @IsEnum(PaymentType)
  paymentType!: PaymentType;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  totalAmount!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ShipmentItemDto)
  items!: ShipmentItemDto[];

  /** Clave de idempotencia generada por el cliente (cola offline). */
  @IsOptional()
  @IsUUID()
  clientRequestId?: string;
}