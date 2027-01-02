import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { appConfig } from './config/app.config';
import { envValidationSchema } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { UsersModule } from './modules/users/users.module';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { AuditLogsModule } from './modules/audit-logs/audit-logs.module';
import { MasterDataModule } from './modules/master-data/master-data.module';
import { StrategyModule } from './modules/strategy/strategy.module';
import { CompanyProfileModule } from './modules/company-profile/company-profile.module';
import { ResearchModule } from './modules/research/research.module';
import { TowsStrategyModule } from './modules/tows-strategy/tows-strategy.module';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', '../.env'],
      load: [appConfig],
      validationSchema: envValidationSchema,
      validationOptions: {
        abortEarly: false,
        allowUnknown: true,
      },
    }),
    DatabaseModule,
    HealthModule,
    UsersModule,
    AuthModule,
    AuditLogsModule,
    MasterDataModule,
    StrategyModule,
    CompanyProfileModule,
    ResearchModule,
    TowsStrategyModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
