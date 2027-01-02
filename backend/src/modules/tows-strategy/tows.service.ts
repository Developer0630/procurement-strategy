import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SwotAnalysis } from '../strategy/entities/swot-analysis.entity';
import { SwotFactor } from '../strategy/entities/swot-factor.entity';
import { SwotQuadrant, SwotScope } from '../strategy/entities/swot.enums';
import {
  CreateTowsMatrixDto,
  CreateTowsStrategyDto,
  QueryTowsMatricesDto,
  UpdateTowsStrategyDto,
} from './dto/tows.dto';
import { TowsMatrix } from './entities/tows-matrix.entity';
import { TowsStrategyFactor } from './entities/tows-strategy-factor.entity';
import { TowsStrategy } from './entities/tows-strategy.entity';
import {
  TowsQuadrant,
  TowsStrategyOrigin,
  TowsStrategyPriority,
} from './tows-strategy.enums';

const QUADRANT_REQUIRED_PAIR: Record<
  TowsQuadrant,
  readonly [SwotQuadrant, SwotQuadrant]
> = {
  [TowsQuadrant.SO]: [SwotQuadrant.STRENGTHS, SwotQuadrant.OPPORTUNITIES],
  [TowsQuadrant.WO]: [SwotQuadrant.WEAKNESSES, SwotQuadrant.OPPORTUNITIES],
  [TowsQuadrant.ST]: [SwotQuadrant.STRENGTHS, SwotQuadrant.THREATS],
  [TowsQuadrant.WT]: [SwotQuadrant.WEAKNESSES, SwotQuadrant.THREATS],
};

function isUniqueConstraintViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError;
  if (typeof driverError !== 'object' || driverError === null) return false;
  const code = 'code' in driverError ? driverError.code : undefined;
  const errno = 'errno' in driverError ? driverError.errno : undefined;
  return code === '23505' || code === 'ER_DUP_ENTRY' || errno === 1062;
}

export interface TowsMatrixVersionUpdateResult {
  matrix: TowsMatrix;
  previousMatrixId: string;
  updatedStrategyId: string;
}

export interface TowsMatrixStrategyAddResult {
  matrix: TowsMatrix;
  previousMatrixId: string;
  createdStrategyId: string;
}

@Injectable()
export class TowsService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(TowsMatrix)
    private readonly matrixRepository: Repository<TowsMatrix>,
    @InjectRepository(SwotAnalysis)
    private readonly swotRepository: Repository<SwotAnalysis>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async createMatrix(
    dto: CreateTowsMatrixDto,
    actorId: string,
  ): Promise<TowsMatrix> {
    let createdMatrixId: string;
    let swotAnalysisId: string;
    let versionNumber: number;

    try {
      const created = await this.dataSource.transaction(async (manager) => {
        const swot = await this.lockAndValidateSwotAnalysis(
          manager,
          dto.swotAnalysisId,
        );
        const nextVersion = await this.getNextVersionNumber(manager, swot.id);
        const matrices = manager.getRepository(TowsMatrix);

        const defaultTitle = `TOWS Matrix v${nextVersion} — ${swot.title}`.slice(
          0,
          200,
        );
        const matrix = matrices.create({
          swotAnalysisId: swot.id,
          scope: swot.scope,
          itemId: swot.scope === SwotScope.PRODUCT ? (swot.itemId ?? null) : null,
          period: swot.period,
          versionNumber: nextVersion,
          title: dto.title?.trim() || defaultTitle,
          notes: dto.notes ?? null,
          createdBy: actorId,
        });

        const savedMatrix = await matrices.save(matrix);

        if (dto.strategies && dto.strategies.length > 0) {
          for (let idx = 0; idx < dto.strategies.length; idx++) {
            await this.persistStrategyInTransaction(
              manager,
              savedMatrix,
              dto.strategies[idx],
              actorId,
              dto.strategies[idx].sortOrder ?? idx,
            );
          }
        }

        return this.loadMatrixDetail(manager, savedMatrix.id);
      });

      createdMatrixId = created.id;
      swotAnalysisId = created.swotAnalysisId;
      versionNumber = created.versionNumber;

      await this.auditLogsService.log({
        userId: actorId,
        action: 'TOWS_MATRIX_CREATED',
        entityType: 'TOWS_MATRIX',
        entityId: createdMatrixId,
        details: {
          swotAnalysisId,
          versionNumber,
          strategyCount: created.strategies?.length ?? 0,
        },
      });

      return created;
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        throw new ConflictException(
          'Xung đột tạo phiên bản TOWS Matrix đồng thời. Vui lòng thử lại.',
        );
      }
      throw error;
    }
  }

  async listMatrices(query: QueryTowsMatricesDto): Promise<TowsMatrix[]> {
    const qb = this.matrixRepository
      .createQueryBuilder('matrix')
      .leftJoinAndSelect('matrix.strategies', 'strategy')
      .orderBy('matrix.versionNumber', 'DESC')
      .addOrderBy('matrix.createdAt', 'DESC')
      .addOrderBy('strategy.quadrant', 'ASC')
      .addOrderBy('strategy.sortOrder', 'ASC')
      .take(query.limit ?? 50);

    if (query.swotAnalysisId) {
      qb.andWhere('matrix.swotAnalysisId = :swotAnalysisId', {
        swotAnalysisId: query.swotAnalysisId,
      });
    }
    if (query.scope) {
      qb.andWhere('matrix.scope = :scope', { scope: query.scope });
    }
    if (query.itemId) {
      qb.andWhere('matrix.itemId = :itemId', { itemId: query.itemId });
    }
    if (query.period) {
      qb.andWhere('matrix.period = :period', { period: query.period });
    }

    return qb.getMany();
  }

  async getVersionHistory(swotAnalysisId: string): Promise<TowsMatrix[]> {
    const swot = await this.swotRepository.findOne({
      where: { id: swotAnalysisId },
      select: ['id'],
    });
    if (!swot) {
      throw new NotFoundException(
        `Không tìm thấy SWOT Analysis "${swotAnalysisId}".`,
      );
    }

    return this.matrixRepository.find({
      where: { swotAnalysisId },
      relations: {
        strategies: {
          factorLinks: {
            swotFactor: true,
          },
        },
      },
      order: {
        versionNumber: 'DESC',
        createdAt: 'DESC',
      },
    });
  }

  async getMatrixDetail(matrixId: string): Promise<TowsMatrix> {
    return this.loadMatrixDetail(this.dataSource.manager, matrixId);
  }

  /**
   * Strict append-only strategy addition:
   * Never mutates an existing TOWS Matrix version. Creates a new matrix version
   * (versionNumber + 1) under a pessimistic_write lock on the parent SWOT Analysis,
   * clones all strategies and SWOT factor links from the source version, and appends
   * the newly validated strategy into the new version.
   */
  async addStrategy(
    matrixId: string,
    dto: CreateTowsStrategyDto,
    actorId: string,
  ): Promise<TowsMatrixStrategyAddResult> {
    try {
      const result = await this.dataSource.transaction(async (manager) => {
        const matrices = manager.getRepository(TowsMatrix);
        const sourceMatrix = await matrices.findOne({
          where: { id: matrixId },
        });
        if (!sourceMatrix) {
          throw new NotFoundException(
            `Không tìm thấy TOWS Matrix "${matrixId}".`,
          );
        }

        // Lock parent SWOT row to serialize concurrent version creation
        const swot = await this.lockAndValidateSwotAnalysis(
          manager,
          sourceMatrix.swotAnalysisId,
        );

        const sourceStrategies = await manager
          .getRepository(TowsStrategy)
          .find({
            where: { matrixId: sourceMatrix.id },
            relations: { factorLinks: true },
            order: { quadrant: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' },
          });

        const nextVersion = await this.getNextVersionNumber(manager, swot.id);
        const newMatrix = matrices.create({
          swotAnalysisId: swot.id,
          scope: swot.scope,
          itemId: swot.scope === SwotScope.PRODUCT ? (swot.itemId ?? null) : null,
          period: swot.period,
          versionNumber: nextVersion,
          title: sourceMatrix.title,
          notes: sourceMatrix.notes ?? null,
          createdBy: actorId,
        });
        const savedNewMatrix = await matrices.save(newMatrix);

        for (const existingStrategy of sourceStrategies) {
          await this.persistStrategyInTransaction(
            manager,
            savedNewMatrix,
            {
              quadrant: existingStrategy.quadrant,
              title: existingStrategy.title,
              description: existingStrategy.description,
              rationale: existingStrategy.rationale,
              evidenceSummary: existingStrategy.evidenceSummary ?? null,
              priority: existingStrategy.priority,
              origin: existingStrategy.origin,
              sortOrder: existingStrategy.sortOrder,
              swotFactorIds: (existingStrategy.factorLinks ?? []).map(
                (link) => link.swotFactorId,
              ),
            },
            actorId,
            existingStrategy.sortOrder,
          );
        }

        const createdStrategy = await this.persistStrategyInTransaction(
          manager,
          savedNewMatrix,
          dto,
          actorId,
          dto.sortOrder ?? sourceStrategies.length,
        );

        const detailed = await this.loadMatrixDetail(manager, savedNewMatrix.id);
        return {
          matrix: detailed,
          previousMatrixId: sourceMatrix.id,
          createdStrategyId: createdStrategy.id,
        };
      });

      await this.auditLogsService.log({
        userId: actorId,
        action: 'TOWS_STRATEGY_CREATED',
        entityType: 'TOWS_MATRIX',
        entityId: result.matrix.id,
        details: {
          previousMatrixId: result.previousMatrixId,
          createdStrategyId: result.createdStrategyId,
          swotAnalysisId: result.matrix.swotAnalysisId,
          versionNumber: result.matrix.versionNumber,
          quadrant: dto.quadrant,
          factorCount: dto.swotFactorIds.length,
        },
      });

      return result;
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        throw new ConflictException(
          'Xung đột tạo phiên bản TOWS Matrix đồng thời. Vui lòng thử lại.',
        );
      }
      throw error;
    }
  }

  /**
   * Append-only versioned update of a TOWS strategy:
   * Never mutates the historical matrix or strategy in place. Instead, creates
   * a new TOWS matrix version (versionNumber + 1) under a pessimistic lock on
   * the parent SWOT Analysis, clones sibling strategies with their factor links,
   * and writes the updated strategy (with full SWOT factor & quadrant re-validation).
   */
  async updateStrategyVersioned(
    matrixId: string,
    strategyId: string,
    dto: UpdateTowsStrategyDto,
    actorId: string,
  ): Promise<TowsMatrixVersionUpdateResult> {
    const hasChanges =
      dto.quadrant !== undefined ||
      dto.title !== undefined ||
      dto.description !== undefined ||
      dto.rationale !== undefined ||
      dto.evidenceSummary !== undefined ||
      dto.priority !== undefined ||
      dto.origin !== undefined ||
      dto.sortOrder !== undefined ||
      dto.swotFactorIds !== undefined;

    if (!hasChanges) {
      throw new BadRequestException(
        'Cần cung cấp ít nhất một trường để cập nhật chiến lược TOWS.',
      );
    }

    try {
      const result = await this.dataSource.transaction(async (manager) => {
        const matrices = manager.getRepository(TowsMatrix);
        const sourceMatrix = await matrices.findOne({
          where: { id: matrixId },
        });
        if (!sourceMatrix) {
          throw new NotFoundException(
            `Không tìm thấy TOWS Matrix "${matrixId}".`,
          );
        }

        const swot = await this.lockAndValidateSwotAnalysis(
          manager,
          sourceMatrix.swotAnalysisId,
        );

        const sourceStrategies = await manager
          .getRepository(TowsStrategy)
          .find({
            where: { matrixId: sourceMatrix.id },
            relations: { factorLinks: true },
            order: { quadrant: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' },
          });

        const targetStrategy = sourceStrategies.find(
          (item) => item.id === strategyId,
        );
        if (!targetStrategy) {
          throw new NotFoundException(
            `Không tìm thấy chiến lược TOWS "${strategyId}" trong matrix "${matrixId}".`,
          );
        }

        const nextVersion = await this.getNextVersionNumber(manager, swot.id);
        const newMatrix = matrices.create({
          swotAnalysisId: swot.id,
          scope: swot.scope,
          itemId: swot.scope === SwotScope.PRODUCT ? (swot.itemId ?? null) : null,
          period: swot.period,
          versionNumber: nextVersion,
          title: sourceMatrix.title,
          notes:
            dto.versionNotes !== undefined
              ? dto.versionNotes
              : sourceMatrix.notes ?? null,
          createdBy: actorId,
        });
        const savedNewMatrix = await matrices.save(newMatrix);

        let updatedStrategyId = '';

        for (const existingStrategy of sourceStrategies) {
          const isTarget = existingStrategy.id === targetStrategy.id;
          const nextQuadrant =
            isTarget && dto.quadrant !== undefined
              ? dto.quadrant
              : existingStrategy.quadrant;
          const nextFactorIds =
            isTarget && dto.swotFactorIds !== undefined
              ? dto.swotFactorIds
              : (existingStrategy.factorLinks ?? []).map(
                  (link) => link.swotFactorId,
                );

          const strategyInput: CreateTowsStrategyDto = {
            quadrant: nextQuadrant,
            title:
              isTarget && dto.title !== undefined
                ? dto.title
                : existingStrategy.title,
            description:
              isTarget && dto.description !== undefined
                ? dto.description
                : existingStrategy.description,
            rationale:
              isTarget && dto.rationale !== undefined
                ? dto.rationale
                : existingStrategy.rationale,
            evidenceSummary:
              isTarget && dto.evidenceSummary !== undefined
                ? dto.evidenceSummary
                : existingStrategy.evidenceSummary ?? null,
            priority:
              isTarget && dto.priority !== undefined
                ? dto.priority
                : existingStrategy.priority,
            origin:
              isTarget && dto.origin !== undefined
                ? dto.origin
                : existingStrategy.origin,
            sortOrder:
              isTarget && dto.sortOrder !== undefined
                ? dto.sortOrder
                : existingStrategy.sortOrder,
            swotFactorIds: nextFactorIds,
          };

          const persisted = await this.persistStrategyInTransaction(
            manager,
            savedNewMatrix,
            strategyInput,
            actorId,
            strategyInput.sortOrder ?? 0,
          );
          if (isTarget) {
            updatedStrategyId = persisted.id;
          }
        }

        const detailed = await this.loadMatrixDetail(manager, savedNewMatrix.id);
        return {
          matrix: detailed,
          previousMatrixId: sourceMatrix.id,
          updatedStrategyId,
        };
      });

      await this.auditLogsService.log({
        userId: actorId,
        action: 'TOWS_STRATEGY_VERSION_CREATED',
        entityType: 'TOWS_MATRIX',
        entityId: result.matrix.id,
        details: {
          previousMatrixId: result.previousMatrixId,
          previousStrategyId: strategyId,
          updatedStrategyId: result.updatedStrategyId,
          swotAnalysisId: result.matrix.swotAnalysisId,
          versionNumber: result.matrix.versionNumber,
        },
      });

      return result;
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        throw new ConflictException(
          'Xung đột tạo phiên bản TOWS Matrix đồng thời. Vui lòng thử lại.',
        );
      }
      throw error;
    }
  }

  private async lockAndValidateSwotAnalysis(
    manager: EntityManager,
    swotAnalysisId: string,
  ): Promise<SwotAnalysis> {
    const swot = await manager.getRepository(SwotAnalysis).findOne({
      where: { id: swotAnalysisId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!swot) {
      throw new NotFoundException(
        `Không tìm thấy SWOT Analysis "${swotAnalysisId}".`,
      );
    }

    if (
      (swot.scope === SwotScope.COMPANY_WIDE && swot.itemId != null) ||
      (swot.scope === SwotScope.PRODUCT && !swot.itemId)
    ) {
      throw new BadRequestException(
        'SWOT Analysis có dữ liệu scope/itemId không hợp lệ, không thể tạo TOWS Matrix.',
      );
    }

    if (!swot.period || !swot.period.trim()) {
      throw new BadRequestException(
        'SWOT Analysis thiếu kỳ phân tích (period), không thể tạo TOWS Matrix.',
      );
    }

    const factorCount = await manager.getRepository(SwotFactor).count({
      where: { swotAnalysisId: swot.id },
    });
    if (factorCount === 0) {
      throw new BadRequestException(
        'SWOT Analysis chưa có SWOT factors chuẩn hóa để xây dựng TOWS Matrix.',
      );
    }

    return swot;
  }

  private async getNextVersionNumber(
    manager: EntityManager,
    swotAnalysisId: string,
  ): Promise<number> {
    const latest = await manager.getRepository(TowsMatrix).findOne({
      where: { swotAnalysisId },
      order: { versionNumber: 'DESC' },
      select: ['id', 'versionNumber'],
    });
    return (latest?.versionNumber ?? 0) + 1;
  }

  private async persistStrategyInTransaction(
    manager: EntityManager,
    matrix: TowsMatrix,
    dto: CreateTowsStrategyDto,
    actorId: string,
    sortOrder: number,
  ): Promise<TowsStrategy> {
    const validatedFactors = await this.validateSwotFactorsInTransaction(
      manager,
      matrix.swotAnalysisId,
      dto.quadrant,
      dto.swotFactorIds,
    );

    const strategiesRepo = manager.getRepository(TowsStrategy);
    const factorLinksRepo = manager.getRepository(TowsStrategyFactor);

    const strategy = strategiesRepo.create({
      matrixId: matrix.id,
      swotAnalysisId: matrix.swotAnalysisId,
      quadrant: dto.quadrant,
      title: dto.title.trim(),
      description: dto.description.trim(),
      rationale: dto.rationale.trim(),
      evidenceSummary: dto.evidenceSummary?.trim() || null,
      priority: dto.priority ?? TowsStrategyPriority.MEDIUM,
      origin: dto.origin ?? TowsStrategyOrigin.USER_ENTERED,
      sortOrder,
      createdBy: actorId,
    });
    const savedStrategy = await strategiesRepo.save(strategy);

    const links = validatedFactors.map((factor) =>
      factorLinksRepo.create({
        towsStrategyId: savedStrategy.id,
        swotFactorId: factor.id,
        swotAnalysisId: matrix.swotAnalysisId,
      }),
    );
    await factorLinksRepo.save(links);

    const loaded = await strategiesRepo.findOne({
      where: { id: savedStrategy.id },
      relations: {
        factorLinks: {
          swotFactor: true,
        },
      },
    });
    return loaded ?? savedStrategy;
  }

  /**
   * Validates ALL provided SWOT factor IDs inside the active transaction:
   * 1. Non-empty and zero duplicate IDs.
   * 2. Every factor ID exists in `swot_factors`.
   * 3. Every factor belongs to `swotAnalysisId` (no cross-SWOT linking).
   * 4. Every factor's quadrant belongs to the allowed pair for `towsQuadrant`
   *    AND both sides of the TOWS pair are represented (e.g. SO = S + O).
   */
  private async validateSwotFactorsInTransaction(
    manager: EntityManager,
    swotAnalysisId: string,
    towsQuadrant: TowsQuadrant,
    swotFactorIds: string[],
  ): Promise<SwotFactor[]> {
    if (!Array.isArray(swotFactorIds) || swotFactorIds.length === 0) {
      throw new BadRequestException(
        'Mỗi chiến lược TOWS phải liên kết ít nhất các SWOT factors căn cứ.',
      );
    }

    const uniqueIds = new Set(swotFactorIds);
    if (uniqueIds.size !== swotFactorIds.length) {
      throw new BadRequestException(
        'Danh sách swotFactorIds không được chứa factor trùng lặp.',
      );
    }

    const factors = await manager.getRepository(SwotFactor).find({
      where: { id: In(swotFactorIds) },
    });

    if (factors.length !== swotFactorIds.length) {
      const foundIds = new Set(factors.map((f) => f.id));
      const missingIds = swotFactorIds.filter((id) => !foundIds.has(id));
      throw new NotFoundException(
        `Không tìm thấy SWOT factor: ${missingIds.join(', ')}.`,
      );
    }

    const [requiredInternal, requiredExternal] =
      QUADRANT_REQUIRED_PAIR[towsQuadrant];
    let hasInternal = false;
    let hasExternal = false;

    for (const factor of factors) {
      if (factor.swotAnalysisId !== swotAnalysisId) {
        throw new BadRequestException(
          `SWOT factor "${factor.id}" không thuộc SWOT Analysis "${swotAnalysisId}".`,
        );
      }

      if (factor.quadrant === requiredInternal) {
        hasInternal = true;
      } else if (factor.quadrant === requiredExternal) {
        hasExternal = true;
      } else {
        throw new BadRequestException(
          `Nhóm ${towsQuadrant} chỉ chấp nhận SWOT factors thuộc ${requiredInternal} và ${requiredExternal}; factor "${factor.id}" thuộc ${factor.quadrant}.`,
        );
      }
    }

    if (!hasInternal || !hasExternal) {
      throw new BadRequestException(
        `Chiến lược nhóm ${towsQuadrant} phải kết hợp ít nhất một yếu tố ${requiredInternal} và một yếu tố ${requiredExternal}.`,
      );
    }

    return factors;
  }

  private async loadMatrixDetail(
    manager: EntityManager,
    matrixId: string,
  ): Promise<TowsMatrix> {
    const matrix = await manager.getRepository(TowsMatrix).findOne({
      where: { id: matrixId },
      relations: {
        strategies: {
          factorLinks: {
            swotFactor: true,
          },
        },
      },
      order: {
        strategies: {
          quadrant: 'ASC',
          sortOrder: 'ASC',
          createdAt: 'ASC',
        },
      },
    });

    if (!matrix) {
      throw new NotFoundException(`Không tìm thấy TOWS Matrix "${matrixId}".`);
    }

    return matrix;
  }
}
