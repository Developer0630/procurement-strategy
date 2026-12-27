import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { RoleCode } from '../../../common/constants/roles.enum';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Nguyễn Văn A (Updated)' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  fullName?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    enum: RoleCode,
    isArray: true,
    example: [RoleCode.PROCUREMENT_MANAGER],
  })
  @IsOptional()
  @IsArray()
  @IsEnum(RoleCode, { each: true })
  roleCodes?: RoleCode[];
}