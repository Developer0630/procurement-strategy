import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';

describe('Health & Database Compatibility (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    dataSource = app.get(DataSource);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /api/v1/health/live returns 200 ok', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200);

    expect(response.body.status).toBe('ok');
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('GET /api/v1/health confirms active database connectivity', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.body.database.status).toBe('up');
    expect(['mysql', 'postgres']).toContain(response.body.database.type);
    expect(typeof response.body.database.latencyMs).toBe('number');
  });

  it('GET /api/v1/health/ready returns 200 ok', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.body.database.status).toBe('up');
  });

  it('keeps synchronize disabled and has migrations table present', async () => {
    expect(dataSource.options.synchronize).toBe(false);
    const rows = await dataSource.query(
      'SELECT COUNT(*) AS cnt FROM typeorm_migrations',
    );
    expect(Number(rows[0].cnt ?? rows[0].CNT)).toBeGreaterThanOrEqual(1);
  });

  it('returns structured 404 JSON from global exception filter', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/non-existent-route')
      .expect(404);

    expect(response.body).toMatchObject({
      statusCode: 404,
      path: '/api/v1/non-existent-route',
      method: 'GET',
    });
  });
});
