import {
  ArrayNotEmpty,
  IsArray,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsString,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { RoleCode } from '../../../common/constants/roles.enum';

export class CreateUserDto {
  @ApiProperty({ example: 'analyst@procurement.local' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Nguyễn Văn A' })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({ example: 'Analyst@123' })
  @IsString()
  @MinLength(8)
  password: string;

  @ApiProperty({
    enum: RoleCode,
    isArray: true,
    example: [RoleCode.PROCUREMENT_ANALYST],
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(RoleCode, { each: true })
  roleCodes: RoleCode[];
}