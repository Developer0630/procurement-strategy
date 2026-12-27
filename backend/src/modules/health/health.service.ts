import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { resolveDbType } from '../../database/database.constants';
import {
  DatabaseHealthDto,
  HealthResponseDto,
  LivenessResponseDto,
} from './dto/health-response.dto';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {}

  getLiveness(): LivenessResponseDto {
    return {
      status: 'ok',
      service:
        this.configService.get<string>('app.appName') ??
        'Procurement Strategy API',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
    };
  }

  async checkHealth(): Promise<HealthResponseDto> {
    const database = await this.checkDatabase();
    return {
      status: database.status === 'up' ? 'ok' : 'error',
      service:
        this.configService.get<string>('app.appName') ??
        'Procurement Strategy API',
      version: this.configService.get<string>('app.appVersion') ?? '0.1.0',
      environment:
        this.configService.get<string>('app.nodeEnv') ?? 'development',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      database,
    };
  }

  private async checkDatabase(): Promise<DatabaseHealthDto> {
    const dbType = resolveDbType(
      this.configService.get<string>('DB_TYPE') ?? this.dataSource.options.type,
    );
    const start = Date.now();

    try {
      if (!this.dataSource.isInitialized) {
        return {
          status: 'down',
          type: dbType,
          latencyMs: Date.now() - start,
          message: 'Database connection is not initialized',
        };
      }

      const versionQuery =
        dbType === 'postgres'
          ? 'SELECT version() AS version'
          : 'SELECT VERSION() AS version';
      const rows = (await this.dataSource.query(versionQuery)) as Array<{
        version?: string;
      }>;
      const rawVersion = rows?.[0]?.version;

      return {
        status: 'up',
        type: dbType,
        latencyMs: Date.now() - start,
        version: rawVersion ? rawVersion.split(' ').slice(0, 2).join(' ') : undefined,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown database error';
      this.logger.warn(`Database health check failed: ${errorMessage}`);
      return {
        status: 'down',
        type: dbType,
        latencyMs: Date.now() - start,
        message: 'Database connectivity check failed',
      };
    }
  }
}
