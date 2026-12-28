import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

export interface CreateAuditLogInput {
  userId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  details?: Record<string, unknown> | string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {}

  async log(input: CreateAuditLogInput): Promise<void> {
    try {
      const serializedDetails =
        input.details == null
          ? null
          : typeof input.details === 'string'
            ? input.details
            : JSON.stringify(input.details);

      const entry = this.auditLogRepository.create({
        userId: input.userId ?? null,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        details: serializedDetails,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 512) : null,
      });

      await this.auditLogRepository.save(entry);
    } catch {
      // Không làm gián đoạn luồng nghiệp vụ chính nếu ghi log gặp sự cố tạm thời
    }
  }

  async findAll(query: QueryAuditLogsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.auditLogRepository
      .createQueryBuilder('log')
      .orderBy('log.createdAt', 'DESC');

    if (query.action) {
      qb.andWhere('log.action = :action', { action: query.action });
    }

    if (query.entityType) {
      qb.andWhere('log.entityType = :entityType', {
        entityType: query.entityType,
      });
    }

    if (query.userId) {
      qb.andWhere('log.userId = :userId', { userId: query.userId });
    }

    if (query.fromDate) {
      qb.andWhere('log.createdAt >= :fromDate', {
        fromDate: new Date(`${query.fromDate}T00:00:00.000Z`),
      });
    }

    if (query.toDate) {
      qb.andWhere('log.createdAt <= :toDate', {
        toDate: new Date(`${query.toDate}T23:59:59.999Z`),
      });
    }

    const [items, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: items.map((item) => ({
        ...item,
        details: item.details ? this.safeParseJson(item.details) : null,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  private safeParseJson(raw: string): Record<string, unknown> | string {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return raw;
    }
  }
}