import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, QueryFailedError, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SwotAnalysis } from '../strategy/entities/swot-analysis.entity';
import { SwotFactor } from '../strategy/entities/swot-factor.entity';
import { SwotQuadrant, SwotScope } from '../strategy/entities/swot.enums';
import { TowsMatrix } from './entities/tows-matrix.entity';
import { TowsStrategyFactor } from './entities/tows-strategy-factor.entity';
import { TowsStrategy } from './entities/tows-strategy.entity';
import {
  TowsQuadrant,
  TowsStrategyOrigin,
  TowsStrategyPriority,
} from './tows-strategy.enums';
import { TowsService } from './tows.service';

const SWOT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_SWOT_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_ID = '33333333-3333-4333-8333-333333333333';
const ACTOR_ID = '44444444-4444-4444-8444-444444444444';

const FACTOR_S = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const FACTOR_W = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const FACTOR_O = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
const FACTOR_T = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';
const FACTOR_S2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5';
const FACTOR_OTHER_SWOT_O = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const FACTOR_MISSING = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';

interface InMemoryStore {
  swots: SwotAnalysis[];
  factors: SwotFactor[];
  matrices: TowsMatrix[];
  strategies: TowsStrategy[];
  factorLinks: TowsStrategyFactor[];
  lockCalls: Array<{ entity: string; id: string; mode?: string }>;
}

function createTransactionalHarness(initial?: Partial<InMemoryStore>) {
  let seq = 1;
  const nextUuid = () =>
    `99999999-9999-4999-8999-${String(seq++).padStart(12, '0')}`;

  const committed: InMemoryStore = {
    swots: initial?.swots ? [...initial.swots] : [],
    factors: initial?.factors ? [...initial.factors] : [],
    matrices: initial?.matrices ? [...initial.matrices] : [],
    strategies: initial?.strategies ? [...initial.strategies] : [],
    factorLinks: initial?.factorLinks ? [...initial.factorLinks] : [],
    lockCalls: [],
  };

  // Mutex promise chain to simulate row-level pessimistic_write serialization
  let lockChain: Promise<void> = Promise.resolve();

  const buildManager = (working: InMemoryStore): EntityManager => {
    const swotRepo = {
      findOne: jest.fn(
        async (opts: {
          where: { id: string };
          lock?: { mode: string };
        }) => {
          if (opts.lock?.mode) {
            committed.lockCalls.push({
              entity: 'SwotAnalysis',
              id: opts.where.id,
              mode: opts.lock.mode,
            });
          }
          return working.swots.find((s) => s.id === opts.where.id) ?? null;
        },
      ),
    };

    const factorRepo = {
      count: jest.fn(async (opts: { where: { swotAnalysisId: string } }) =>
        working.factors.filter(
          (f) => f.swotAnalysisId === opts.where.swotAnalysisId,
        ).length,
      ),
      find: jest.fn(async (opts: { where: { id: { _value?: string[]; value?: string[] } } }) => {
        const ids: string[] = opts.where.id?._value ?? opts.where.id?.value ?? [];
        return working.factors.filter((f) => ids.includes(f.id));
      }),
    };

    const hydrateStrategy = (s: TowsStrategy): TowsStrategy => {
      const links = working.factorLinks
        .filter((l) => l.towsStrategyId === s.id)
        .map((l) => ({
          ...l,
          swotFactor: working.factors.find((f) => f.id === l.swotFactorId),
        })) as TowsStrategyFactor[];
      return { ...s, factorLinks: links };
    };

    const hydrateMatrix = (m: TowsMatrix): TowsMatrix => ({
      ...m,
      strategies: working.strategies
        .filter((s) => s.matrixId === m.id)
        .sort((a, b) => a.quadrant.localeCompare(b.quadrant) || a.sortOrder - b.sortOrder)
        .map(hydrateStrategy),
    });

    const matrixRepo = {
      create: jest.fn((data: Partial<TowsMatrix>) => ({
        id: nextUuid(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      })),
      save: jest.fn(async (entity: TowsMatrix) => {
        const duplicate = working.matrices.find(
          (m) =>
            m.swotAnalysisId === entity.swotAnalysisId &&
            m.versionNumber === entity.versionNumber &&
            m.id !== entity.id,
        );
        if (duplicate) {
          throw new QueryFailedError('INSERT', [], {
            code: '23505',
          } as unknown as Error);
        }
        working.matrices.push(entity);
        return entity;
      }),
      findOne: jest.fn(
        async (opts: {
          where: { id?: string; swotAnalysisId?: string };
          order?: { versionNumber?: 'DESC' | 'ASC' };
          relations?: unknown;
        }) => {
          let rows = working.matrices;
          if (opts.where.id) {
            rows = rows.filter((m) => m.id === opts.where.id);
          }
          if (opts.where.swotAnalysisId) {
            rows = rows.filter(
              (m) => m.swotAnalysisId === opts.where.swotAnalysisId,
            );
          }
          if (opts.order?.versionNumber === 'DESC') {
            rows = [...rows].sort((a, b) => b.versionNumber - a.versionNumber);
          }
          const found = rows[0];
          if (!found) return null;
          return opts.relations ? hydrateMatrix(found) : { ...found };
        },
      ),
      find: jest.fn(async (opts: { where?: { swotAnalysisId?: string } }) => {
        let rows = working.matrices;
        if (opts.where?.swotAnalysisId) {
          rows = rows.filter(
            (m) => m.swotAnalysisId === opts.where?.swotAnalysisId,
          );
        }
        return [...rows]
          .sort((a, b) => b.versionNumber - a.versionNumber)
          .map(hydrateMatrix);
      }),
    };

    const strategyRepo = {
      create: jest.fn((data: Partial<TowsStrategy>) => ({
        id: nextUuid(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      })),
      save: jest.fn(async (entity: TowsStrategy) => {
        working.strategies.push(entity);
        return entity;
      }),
      findOne: jest.fn(async (opts: { where: { id: string } }) => {
        const found = working.strategies.find((s) => s.id === opts.where.id);
        return found ? hydrateStrategy(found) : null;
      }),
      find: jest.fn(async (opts: { where: { matrixId: string } }) =>
        working.strategies
          .filter((s) => s.matrixId === opts.where.matrixId)
          .map(hydrateStrategy),
      ),
    };

    const factorLinkRepo = {
      create: jest.fn((data: Partial<TowsStrategyFactor>) => ({
        createdAt: new Date(),
        ...data,
      })),
      save: jest.fn(async (entities: TowsStrategyFactor[]) => {
        working.factorLinks.push(...entities);
        return entities;
      }),
    };

    return {
      getRepository: jest.fn((target: unknown) => {
        if (target === SwotAnalysis) return swotRepo;
        if (target === SwotFactor) return factorRepo;
        if (target === TowsMatrix) return matrixRepo;
        if (target === TowsStrategy) return strategyRepo;
        if (target === TowsStrategyFactor) return factorLinkRepo;
        throw new Error(`Unexpected repository: ${String(target)}`);
      }),
    } as unknown as EntityManager;
  };

  const dataSource = {
    manager: buildManager(committed),
    transaction: jest.fn(async <T>(cb: (m: EntityManager) => Promise<T>) => {
      let release!: () => void;
      const previous = lockChain;
      lockChain = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;

      // Snapshot working state so any thrown error rolls back cleanly
      const working: InMemoryStore = {
        swots: [...committed.swots],
        factors: [...committed.factors],
        matrices: [...committed.matrices],
        strategies: [...committed.strategies],
        factorLinks: [...committed.factorLinks],
        lockCalls: committed.lockCalls,
      };

      try {
        const result = await cb(buildManager(working));
        committed.matrices = working.matrices;
        committed.strategies = working.strategies;
        committed.factorLinks = working.factorLinks;
        return result;
      } finally {
        release();
      }
    }),
  } as unknown as DataSource;

  const matrixRepository = {
    find: jest.fn(async (opts: { where?: { swotAnalysisId?: string } }) =>
      buildManager(committed).getRepository(TowsMatrix).find(opts as never),
    ),
    createQueryBuilder: jest.fn(() => {
      const filters: Record<string, unknown> = {};
      const qb: Record<string, jest.Mock> = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        andWhere: jest.fn((_clause: string, params: Record<string, unknown>) => {
          Object.assign(filters, params);
          return qb;
        }),
        getMany: jest.fn(async () =>
          committed.matrices
            .filter((m) =>
              filters.swotAnalysisId
                ? m.swotAnalysisId === filters.swotAnalysisId
                : true,
            )
            .filter((m) => (filters.scope ? m.scope === filters.scope : true))
            .filter((m) => (filters.itemId ? m.itemId === filters.itemId : true))
            .filter((m) => (filters.period ? m.period === filters.period : true))
            .sort((a, b) => b.versionNumber - a.versionNumber),
        ),
      };
      return qb;
    }),
  } as unknown as Repository<TowsMatrix>;

  const swotRepository = {
    findOne: jest.fn(async (opts: { where: { id: string } }) =>
      committed.swots.find((s) => s.id === opts.where.id) ?? null,
    ),
  } as unknown as Repository<SwotAnalysis>;

  const auditLogsService = {
    log: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuditLogsService;

  const service = new TowsService(
    dataSource,
    matrixRepository,
    swotRepository,
    auditLogsService,
  );

  return { service, committed, auditLogsService, dataSource };
}

function makeProductSwot(): SwotAnalysis {
  return {
    id: SWOT_ID,
    title: 'SWOT Container 40ft Q4',
    period: '2026-Q4',
    scope: SwotScope.PRODUCT,
    itemId: ITEM_ID,
    strengths: ['Strong carrier network'],
    weaknesses: ['High spot freight exposure'],
    opportunities: ['Long-term contract discount'],
    threats: ['Port congestion'],
  } as SwotAnalysis;
}

function makeStandardFactors(): SwotFactor[] {
  return [
    {
      id: FACTOR_S,
      swotAnalysisId: SWOT_ID,
      quadrant: SwotQuadrant.STRENGTHS,
      content: 'Strong carrier network',
      sortOrder: 0,
    },
    {
      id: FACTOR_S2,
      swotAnalysisId: SWOT_ID,
      quadrant: SwotQuadrant.STRENGTHS,
      content: 'Volume consolidation',
      sortOrder: 1,
    },
    {
      id: FACTOR_W,
      swotAnalysisId: SWOT_ID,
      quadrant: SwotQuadrant.WEAKNESSES,
      content: 'High spot freight exposure',
      sortOrder: 0,
    },
    {
      id: FACTOR_O,
      swotAnalysisId: SWOT_ID,
      quadrant: SwotQuadrant.OPPORTUNITIES,
      content: 'Long-term contract discount',
      sortOrder: 0,
    },
    {
      id: FACTOR_T,
      swotAnalysisId: SWOT_ID,
      quadrant: SwotQuadrant.THREATS,
      content: 'Port congestion',
      sortOrder: 0,
    },
    {
      id: FACTOR_OTHER_SWOT_O,
      swotAnalysisId: OTHER_SWOT_ID,
      quadrant: SwotQuadrant.OPPORTUNITIES,
      content: 'Unrelated SWOT opportunity',
      sortOrder: 0,
    },
  ] as SwotFactor[];
}

describe('TowsService', () => {
  it('creates a valid TOWS matrix inheriting scope, itemId, and period strictly from SWOT Analysis under pessimistic_write lock', async () => {
    const { service, committed, auditLogsService } = createTransactionalHarness({
      swots: [makeProductSwot()],
      factors: makeStandardFactors(),
    });

    const created = await service.createMatrix(
      {
        swotAnalysisId: SWOT_ID,
        notes: 'Initial Q4 TOWS',
      },
      ACTOR_ID,
    );

    expect(created.swotAnalysisId).toBe(SWOT_ID);
    expect(created.scope).toBe(SwotScope.PRODUCT);
    expect(created.itemId).toBe(ITEM_ID);
    expect(created.period).toBe('2026-Q4');
    expect(created.versionNumber).toBe(1);
    expect(created.createdBy).toBe(ACTOR_ID);
    expect(committed.lockCalls).toContainEqual({
      entity: 'SwotAnalysis',
      id: SWOT_ID,
      mode: 'pessimistic_write',
    });
    expect(auditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: ACTOR_ID,
        action: 'TOWS_MATRIX_CREATED',
        entityType: 'TOWS_MATRIX',
        entityId: created.id,
      }),
    );
  });

  it('rejects matrix creation when SWOT Analysis does not exist or has no normalized factors', async () => {
    const { service } = createTransactionalHarness({
      swots: [makeProductSwot()],
      factors: [],
    });

    await expect(
      service.createMatrix({ swotAnalysisId: OTHER_SWOT_ID }, ACTOR_ID),
    ).rejects.toThrow(NotFoundException);

    await expect(
      service.createMatrix({ swotAnalysisId: SWOT_ID }, ACTOR_ID),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates strategies across all four TOWS quadrants (SO, WO, ST, WT) with linked SWOT factors', async () => {
    const { service } = createTransactionalHarness({
      swots: [makeProductSwot()],
      factors: makeStandardFactors(),
    });

    const matrix = await service.createMatrix(
      {
        swotAnalysisId: SWOT_ID,
        strategies: [
          {
            quadrant: TowsQuadrant.SO,
            title: 'Lock annual carrier contracts',
            description: 'Leverage strong carrier network for volume rebates.',
            rationale: 'Matches S1 + O1.',
            priority: TowsStrategyPriority.HIGH,
            origin: TowsStrategyOrigin.USER_ENTERED,
            swotFactorIds: [FACTOR_S, FACTOR_O],
          },
          {
            quadrant: TowsQuadrant.WO,
            title: 'Shift spot volume to fixed rate tiers',
            description: 'Reduce spot exposure via long-term discounts.',
            rationale: 'Matches W1 + O1.',
            swotFactorIds: [FACTOR_W, FACTOR_O],
          },
          {
            quadrant: TowsQuadrant.ST,
            title: 'Dual-port routing with tier-1 carriers',
            description: 'Use carrier network to bypass congested ports.',
            rationale: 'Matches S1 + T1.',
            swotFactorIds: [FACTOR_S, FACTOR_T],
          },
          {
            quadrant: TowsQuadrant.WT,
            title: 'Cap spot buffer and pre-book safety capacity',
            description: 'Limit exposure to both spot spikes and port delays.',
            rationale: 'Matches W1 + T1.',
            swotFactorIds: [FACTOR_W, FACTOR_T],
          },
        ],
      },
      ACTOR_ID,
    );

    expect(matrix.strategies).toHaveLength(4);
    expect(matrix.strategies.map((s) => s.quadrant).sort()).toEqual([
      TowsQuadrant.SO,
      TowsQuadrant.ST,
      TowsQuadrant.WO,
      TowsQuadrant.WT,
    ]);
    for (const s of matrix.strategies) {
      expect(s.factorLinks).toHaveLength(2);
      expect(s.swotAnalysisId).toBe(SWOT_ID);
    }
  });

  it('rejects non-existent factor, cross-SWOT factor, wrong quadrant factor, single-sided factor, and duplicate factor IDs', async () => {
    const { service } = createTransactionalHarness({
      swots: [makeProductSwot()],
      factors: makeStandardFactors(),
    });
    const matrix = await service.createMatrix({ swotAnalysisId: SWOT_ID }, ACTOR_ID);

    // Non-existent factor
    await expect(
      service.addStrategy(
        matrix.id,
        {
          quadrant: TowsQuadrant.SO,
          title: 'Missing factor',
          description: 'Desc',
          rationale: 'Rat',
          swotFactorIds: [FACTOR_S, FACTOR_MISSING],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(NotFoundException);

    // Factor from another SWOT Analysis (2nd factor, proving ALL factors are validated)
    await expect(
      service.addStrategy(
        matrix.id,
        {
          quadrant: TowsQuadrant.SO,
          title: 'Cross SWOT',
          description: 'Desc',
          rationale: 'Rat',
          swotFactorIds: [FACTOR_S, FACTOR_OTHER_SWOT_O],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);

    // Wrong quadrant (WEAKNESS in SO)
    await expect(
      service.addStrategy(
        matrix.id,
        {
          quadrant: TowsQuadrant.SO,
          title: 'Wrong quadrant',
          description: 'Desc',
          rationale: 'Rat',
          swotFactorIds: [FACTOR_W, FACTOR_O],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);

    // Single-sided (two STRENGTHS in SO without an OPPORTUNITY)
    await expect(
      service.addStrategy(
        matrix.id,
        {
          quadrant: TowsQuadrant.SO,
          title: 'Missing opportunity',
          description: 'Desc',
          rationale: 'Rat',
          swotFactorIds: [FACTOR_S, FACTOR_S2],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);

    // Duplicate factor IDs
    await expect(
      service.addStrategy(
        matrix.id,
        {
          quadrant: TowsQuadrant.SO,
          title: 'Duplicate',
          description: 'Desc',
          rationale: 'Rat',
          swotFactorIds: [FACTOR_S, FACTOR_S],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('serializes concurrent matrix version creation without duplicate version numbers', async () => {
    const { service, committed } = createTransactionalHarness({
      swots: [makeProductSwot()],
      factors: makeStandardFactors(),
    });

    const [m1, m2] = await Promise.all([
      service.createMatrix({ swotAnalysisId: SWOT_ID, title: 'Concurrent A' }, ACTOR_ID),
      service.createMatrix({ swotAnalysisId: SWOT_ID, title: 'Concurrent B' }, ACTOR_ID),
    ]);

    expect([m1.versionNumber, m2.versionNumber].sort()).toEqual([1, 2]);
    expect(committed.matrices).toHaveLength(2);
  });

  it('translates DB unique constraint violation on version conflict into ConflictException', async () => {
    const { service, dataSource } = createTransactionalHarness({
      swots: [makeProductSwot()],
      factors: makeStandardFactors(),
    });
    (dataSource.transaction as jest.Mock).mockRejectedValueOnce(
      new QueryFailedError('INSERT', [], { code: '23505' } as unknown as Error),
    );

    await expect(
      service.createMatrix({ swotAnalysisId: SWOT_ID }, ACTOR_ID),
    ).rejects.toThrow(ConflictException);
  });

  it('rolls back entire transaction when a later strategy fails validation (no partial matrix or strategy persisted)', async () => {
    const { service, committed, auditLogsService } = createTransactionalHarness({
      swots: [makeProductSwot()],
      factors: makeStandardFactors(),
    });

    await expect(
      service.createMatrix(
        {
          swotAnalysisId: SWOT_ID,
          strategies: [
            {
              quadrant: TowsQuadrant.SO,
              title: 'Valid first strategy',
              description: 'Desc',
              rationale: 'Rat',
              swotFactorIds: [FACTOR_S, FACTOR_O],
            },
            {
              quadrant: TowsQuadrant.WT,
              title: 'Invalid second strategy (uses S instead of W)',
              description: 'Desc',
              rationale: 'Rat',
              swotFactorIds: [FACTOR_S, FACTOR_T],
            },
          ],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);

    expect(committed.matrices).toHaveLength(0);
    expect(committed.strategies).toHaveLength(0);
    expect(committed.factorLinks).toHaveLength(0);
    expect(auditLogsService.log).not.toHaveBeenCalled();
  });

  it('updates a strategy using append-only versioning without overwriting the prior version and blocks mutating historical versions', async () => {
    const { service, committed } = createTransactionalHarness({
      swots: [makeProductSwot()],
      factors: makeStandardFactors(),
    });

    const v1 = await service.createMatrix(
      {
        swotAnalysisId: SWOT_ID,
        strategies: [
          {
            quadrant: TowsQuadrant.SO,
            title: 'Original SO title',
            description: 'Original desc',
            rationale: 'Original rationale',
            swotFactorIds: [FACTOR_S, FACTOR_O],
          },
          {
            quadrant: TowsQuadrant.WT,
            title: 'Sibling WT strategy',
            description: 'WT desc',
            rationale: 'WT rationale',
            swotFactorIds: [FACTOR_W, FACTOR_T],
          },
        ],
      },
      ACTOR_ID,
    );

    const soStrategy = v1.strategies.find((s) => s.quadrant === TowsQuadrant.SO)!;

    const updated = await service.updateStrategyVersioned(
      v1.id,
      soStrategy.id,
      {
        title: 'Refined SO title v2',
        priority: TowsStrategyPriority.HIGH,
        versionNotes: 'Tightened SO strategy',
      },
      ACTOR_ID,
    );

    expect(updated.previousMatrixId).toBe(v1.id);
    expect(updated.matrix.versionNumber).toBe(2);
    expect(updated.matrix.strategies).toHaveLength(2);
    const updatedSo = updated.matrix.strategies.find(
      (s) => s.id === updated.updatedStrategyId,
    )!;
    expect(updatedSo.title).toBe('Refined SO title v2');
    expect(updatedSo.priority).toBe(TowsStrategyPriority.HIGH);

    // Prior version v1 remains completely intact
    const v1Reloaded = await service.getMatrixDetail(v1.id);
    expect(
      v1Reloaded.strategies.find((s) => s.id === soStrategy.id)?.title,
    ).toBe('Original SO title');

    // Version history returns v2 then v1
    const history = await service.getVersionHistory(SWOT_ID);
    expect(history.map((m) => m.versionNumber)).toEqual([2, 1]);

    // Adding a strategy creates a new append-only version (v3) without mutating v1 or v2
    const addedFromV1 = await service.addStrategy(
      v1.id,
      {
        quadrant: TowsQuadrant.ST,
        title: 'New ST strategy added via append-only v3',
        description: 'ST desc',
        rationale: 'ST rationale',
        swotFactorIds: [FACTOR_S, FACTOR_T],
      },
      ACTOR_ID,
    );

    expect(addedFromV1.previousMatrixId).toBe(v1.id);
    expect(addedFromV1.matrix.versionNumber).toBe(3);
    expect(addedFromV1.matrix.id).not.toBe(v1.id);
    expect(addedFromV1.matrix.strategies).toHaveLength(3);
    expect(
      addedFromV1.matrix.strategies.map((s) => s.quadrant).sort(),
    ).toEqual([TowsQuadrant.SO, TowsQuadrant.ST, TowsQuadrant.WT]);
    for (const s of addedFromV1.matrix.strategies) {
      expect(s.factorLinks).toHaveLength(2);
    }

    // Prior version v1 remains completely unchanged (still 2 strategies, original IDs & factor links)
    const v1AfterAdd = await service.getMatrixDetail(v1.id);
    expect(v1AfterAdd.strategies).toHaveLength(2);
    expect(v1AfterAdd.strategies.map((s) => s.id)).toEqual(
      v1.strategies.map((s) => s.id),
    );
    expect(v1AfterAdd.strategies.every((s) => s.factorLinks.length === 2)).toBe(
      true,
    );
    expect(committed.matrices).toHaveLength(3);
  });

  it('addStrategy serializes concurrent calls into distinct versions and rolls back cleanly on validation failure without mutating v1', async () => {
    const { service, committed } = createTransactionalHarness({
      swots: [makeProductSwot()],
      factors: makeStandardFactors(),
    });

    const v1 = await service.createMatrix(
      {
        swotAnalysisId: SWOT_ID,
        strategies: [
          {
            quadrant: TowsQuadrant.SO,
            title: 'Base SO strategy',
            description: 'Base desc',
            rationale: 'Base rationale',
            swotFactorIds: [FACTOR_S, FACTOR_O],
          },
        ],
      },
      ACTOR_ID,
    );

    // Failed addStrategy rolls back completely: no v2 created, v1 untouched
    await expect(
      service.addStrategy(
        v1.id,
        {
          quadrant: TowsQuadrant.WT,
          title: 'Invalid WT using S',
          description: 'Desc',
          rationale: 'Rat',
          swotFactorIds: [FACTOR_S, FACTOR_T],
        },
        ACTOR_ID,
      ),
    ).rejects.toThrow(BadRequestException);

    expect(committed.matrices).toHaveLength(1);
    const v1AfterFailure = await service.getMatrixDetail(v1.id);
    expect(v1AfterFailure.strategies).toHaveLength(1);

    // Two concurrent addStrategy requests serialize into v2 and v3, leaving v1 untouched
    const [resA, resB] = await Promise.all([
      service.addStrategy(
        v1.id,
        {
          quadrant: TowsQuadrant.WO,
          title: 'Concurrent WO',
          description: 'WO desc',
          rationale: 'WO rat',
          swotFactorIds: [FACTOR_W, FACTOR_O],
        },
        ACTOR_ID,
      ),
      service.addStrategy(
        v1.id,
        {
          quadrant: TowsQuadrant.ST,
          title: 'Concurrent ST',
          description: 'ST desc',
          rationale: 'ST rat',
          swotFactorIds: [FACTOR_S, FACTOR_T],
        },
        ACTOR_ID,
      ),
    ]);

    expect([resA.matrix.versionNumber, resB.matrix.versionNumber].sort()).toEqual(
      [2, 3],
    );
    expect(resA.matrix.strategies).toHaveLength(2);
    expect(resB.matrix.strategies).toHaveLength(2);

    const v1Final = await service.getMatrixDetail(v1.id);
    expect(v1Final.strategies).toHaveLength(1);
    expect(v1Final.strategies[0].title).toBe('Base SO strategy');
    expect(committed.matrices).toHaveLength(3);
  });
});
