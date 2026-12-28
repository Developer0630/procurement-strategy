import 'dotenv/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port', 3000);
  const apiPrefix = configService.get<string>('app.apiPrefix', 'api/v1');
  const appName = configService.get<string>(
    'app.appName',
    'Procurement Strategy API',
  );
  const appVersion = configService.get<string>('app.appVersion', '0.1.0');
  const corsOrigins = configService.get<string[]>('app.corsOrigins', [
    'http://localhost:5173',
  ]);
  const nodeEnv = configService.get<string>('app.nodeEnv', 'development');

  app.use(
    helmet({
      // Allow Swagger UI inline scripts/styles in non-production environments
      contentSecurityPolicy: nodeEnv === 'production' ? undefined : false,
    }),
  );

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.setGlobalPrefix(apiPrefix);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  // Enable graceful shutdown hooks for Docker / orchestrator signals
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle(appName)
    .setDescription(
      'REST API for the Logistics Procurement Strategy Decision Support System (Phase 1).',
    )
    .setVersion(appVersion)
    .addBearerAuth()
    .addTag('Health', 'Service liveness, readiness, and database connectivity')
    .addTag('Auth', 'Authentication and current user session')
    .addTag('Users', 'User management and role assignment')
    .addTag('Audit Logs', 'System activity and security audit logs')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  await app.listen(port, '0.0.0.0');

  logger.log(
    `${appName} v${appVersion} listening on http://localhost:${port}/${apiPrefix}`,
  );
  logger.log(`Swagger UI available at http://localhost:${port}/api/docs`);
  logger.log(
    `Active database dialect: ${configService.get<string>('DB_TYPE')} (synchronize: false)`,
  );
}

void bootstrap();
