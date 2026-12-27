import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/config/database.config';
import { isValidUuidV4 } from '../src/common/utils/uuid.util';
import { User } from '../src/modules/users/entities/user.entity';

/**
 * Verifies entity portability (UUIDv4 PK, UTC timestamps, soft delete)
 * against the active database (MySQL 8.4 or PostgreSQL 17).
 * Cleans up its synthetic test record in finally block so no fake data remains.
 */
describe('Database Entity Portability (e2e)', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = new DataSource(
      buildDataSourceOptions(process.env, { useSourcePaths: true }),
    );
    await dataSource.initialize();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
  });

  it('persists UUIDv4 primary key, Phase 1 auth columns, and UTC timestamps identically', async () => {
    const repo = dataSource.getRepository(User);
    const suffix = Date.now();
    const testUsername = `phase1_verify_${suffix}`;
    const testEmail = `phase1-verify-${suffix}@example.invalid`;
    let savedId: string | null = null;

    try {
      const beforeInsert = Date.now();
      const user = repo.create({
        username: testUsername,
        email: testEmail,
        passwordHash: 'synthetic-non-login-test-value',
        fullName: 'Phase 1 Schema Verification',
        isActive: true,
        tokenVersion: 0,
      });
      const saved = await repo.save(user);
      const afterInsert = Date.now();
      savedId = saved.id;

      expect(isValidUuidV4(saved.id)).toBe(true);

      const fetched = await repo.findOneByOrFail({ id: saved.id });
      expect(fetched.username).toBe(testUsername);
      expect(fetched.email).toBe(testEmail);
      expect(fetched.isActive).toBe(true);
      expect(fetched.tokenVersion).toBe(0);
      // passwordHash must be excluded from default queries (select: false)
      expect((fetched as Partial<User>).passwordHash).toBeUndefined();
      expect(fetched.createdAt).toBeInstanceOf(Date);
      expect(fetched.createdAt.getTime()).toBeGreaterThanOrEqual(
        beforeInsert - 2000,
      );
      expect(fetched.createdAt.getTime()).toBeLessThanOrEqual(afterInsert + 2000);
      expect(fetched.deletedAt).toBeNull();
    } finally {
      if (savedId) {
        await repo.delete({ id: savedId });
      }
    }
  });
});
