import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { HealthService } from './health.service';

describe('HealthService', () => {
  const createConfigMock = (dbType: 'mysql' | 'postgres') =>
    ({
      get: jest.fn((key: string) => {
        const map: Record<string, string> = {
          'app.appName': 'Procurement Strategy API',
          'app.appVersion': '0.1.0',
          'app.nodeEnv': 'test',
          DB_TYPE: dbType,
        };
        return map[key];
      }),
    }) as unknown as ConfigService;

  it('returns liveness ok without querying the database', () => {
    const dataSource = { isInitialized: false, query: jest.fn() } as unknown as DataSource;
    const service = new HealthService(dataSource, createConfigMock('mysql'));

    const res = service.getLiveness();
    expect(res.status).toBe('ok');
    expect(res.service).toBe('Procurement Strategy API');
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('reports up when MySQL query succeeds', async () => {
    const dataSource = {
      isInitialized: true,
      options: { type: 'mysql' },
      query: jest.fn().mockResolvedValue([{ version: '8.4.3' }]),
    } as unknown as DataSource;
    const service = new HealthService(dataSource, createConfigMock('mysql'));

    const res = await service.checkHealth();
    expect(res.status).toBe('ok');
    expect(res.database.status).toBe('up');
    expect(res.database.type).toBe('mysql');
    expect(res.database.version).toBe('8.4.3');
  });

  it('reports down when database query throws', async () => {
    const dataSource = {
      isInitialized: true,
      options: { type: 'postgres' },
      query: jest.fn().mockRejectedValue(new Error('connection lost')),
    } as unknown as DataSource;
    const service = new HealthService(dataSource, createConfigMock('postgres'));

    const res = await service.checkHealth();
    expect(res.status).toBe('error');
    expect(res.database.status).toBe('down');
    expect(res.database.type).toBe('postgres');
  });
});
