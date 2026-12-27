import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class DatabaseHealthDto {
  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  status: 'up' | 'down';

  @ApiProperty({ enum: ['mysql', 'postgres'], example: 'mysql' })
  type: 'mysql' | 'postgres';

  @ApiProperty({ example: 4 })
  latencyMs: number;

  @ApiPropertyOptional({ example: '8.4.3' })
  version?: string;

  @ApiPropertyOptional({ example: 'Database ping failed' })
  message?: string;
}

export class HealthResponseDto {
  @ApiProperty({ enum: ['ok', 'error'], example: 'ok' })
  status: 'ok' | 'error';

  @ApiProperty({ example: 'Procurement Strategy API' })
  service: string;

  @ApiProperty({ example: '0.1.0' })
  version: string;

  @ApiProperty({ example: 'development' })
  environment: string;

  @ApiProperty({ example: '2026-12-27T08:00:00.000Z' })
  timestamp: string;

  @ApiProperty({ example: 12.34 })
  uptimeSeconds: number;

  @ApiProperty({ type: DatabaseHealthDto })
  database: DatabaseHealthDto;
}

export class LivenessResponseDto {
  @ApiProperty({ enum: ['ok'], example: 'ok' })
  status: 'ok';

  @ApiProperty({ example: 'Procurement Strategy API' })
  service: string;

  @ApiProperty({ example: '2026-12-27T08:00:00.000Z' })
  timestamp: string;

  @ApiProperty({ example: 12.34 })
  uptimeSeconds: number;
}
