import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { buildDataSourceOptions } from '../config/database.config';
import { resolveDbType } from './database.constants';

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dbType = resolveDbType(configService.get<string>('DB_TYPE'));

        return {
          ...buildDataSourceOptions(
            {
              DATABASE_URL: configService.get<string>('DATABASE_URL'),
              DB_TYPE: dbType,
              DB_HOST: configService.get<string>('DB_HOST'),
              DB_PORT: configService.get<number>('DB_PORT')
                ? String(configService.get<number>('DB_PORT'))
                : undefined,
              DB_USERNAME: configService.get<string>('DB_USERNAME'),
              DB_PASSWORD: configService.get<string>('DB_PASSWORD'),
              DB_DATABASE: configService.get<string>('DB_DATABASE'),
              DB_LOGGING: String(configService.get<boolean>('DB_LOGGING')),
              DB_SSL: String(configService.get<boolean>('DB_SSL')),
              DB_SSL_REJECT_UNAUTHORIZED: String(
                configService.get<boolean>('DB_SSL_REJECT_UNAUTHORIZED', true),
              ),
              DB_ALLOW_PUBLIC_KEY_RETRIEVAL: String(
                configService.get<boolean>('DB_ALLOW_PUBLIC_KEY_RETRIEVAL'),
              ),
            },
            {
              useSourcePaths: false,
              dbTypeOverride: dbType,
              includeEntitiesGlob: false,
            },
          ),
          // Automatically register entities imported via TypeOrmModule.forFeature()
          autoLoadEntities: true,
          // Keep retries reasonable on cold container startup
          retryAttempts: 5,
          retryDelay: 2000,
        };
      },
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
