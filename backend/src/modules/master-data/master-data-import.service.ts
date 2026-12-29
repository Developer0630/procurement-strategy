import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as XLSX from 'xlsx';
import { ItemCategory } from './entities/item-category.entity';
import { Supplier } from './entities/supplier.entity';
import { ProcurementItem } from './entities/procurement-item.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

export interface ImportRowError {
  row: number;
  field?: string;
  message: string;
}

export interface ImportResult {
  totalRows: number;
  successCount: number;
  failedCount: number;
  errors: ImportRowError[];
}

@Injectable()
export class MasterDataImportService {
  constructor(
    @InjectRepository(ItemCategory)
    private readonly categoryRepo: Repository<ItemCategory>,
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(ProcurementItem)
    private readonly itemRepo: Repository<ProcurementItem>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private parseFile(file: Express.Multer.File): Record<string, unknown>[] {
    if (!file || !file.buffer?.length) {
      throw new BadRequestException('Vui lòng tải lên file CSV hoặc Excel hợp lệ');
    }
    const workbook = XLSX.read(file.buffer, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new BadRequestException('File không có sheet dữ liệu nào');
    }
    const sheet = workbook.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
    });
    if (!rows.length) {
      throw new BadRequestException('File không có dòng dữ liệu nào');
    }
    return rows;
  }

  private toBoolean(val: unknown, fallback = true): boolean {
    if (val === '' || val === null || val === undefined) return fallback;
    if (typeof val === 'boolean') return val;
    const normalized = String(val).trim().toLowerCase();
    return ['true', '1', 'yes', 'y', 'co', 'có'].includes(normalized);
  }

  private toNumberInRange(
    val: unknown,
    field: string,
    rowNum: number,
    min: number,
    max: number,
    fallback: number,
    errors: ImportRowError[],
  ): number {
    if (val === '' || val === null || val === undefined) return fallback;
    const num = Number(val);
    if (Number.isNaN(num) || num < min || num > max) {
      errors.push({
        row: rowNum,
        field,
        message: `Giá trị phải là số trong khoảng ${min} - ${max}`,
      });
      return fallback;
    }
    return num;
  }

  // ==================== IMPORT CATEGORIES ====================
  async importCategories(
    file: Express.Multer.File,
    userId?: string,
  ): Promise<ImportResult> {
    const rows = this.parseFile(file);
    const errors: ImportRowError[] = [];
    const seenCodes = new Set<string>();
    const toInsert: ItemCategory[] = [];

    const existing = await this.categoryRepo.find({ select: ['code'] });
    const existingCodes = new Set(existing.map((c) => c.code.toUpperCase()));

    rows.forEach((raw, idx) => {
      const rowNum = idx + 2; // +1 header, +1 0-index
      const code = String(raw.code ?? '').trim().toUpperCase();
      const name = String(raw.name ?? '').trim();

      if (!code) {
        errors.push({ row: rowNum, field: 'code', message: 'Thiếu mã nhóm hàng (code)' });
        return;
      }
      if (!name) {
        errors.push({ row: rowNum, field: 'name', message: 'Thiếu tên nhóm hàng (name)' });
        return;
      }
      if (seenCodes.has(code)) {
        errors.push({ row: rowNum, field: 'code', message: `Mã "${code}" bị trùng trong file` });
        return;
      }
      if (existingCodes.has(code)) {
        errors.push({ row: rowNum, field: 'code', message: `Mã "${code}" đã tồn tại trong DB` });
        return;
      }

      seenCodes.add(code);
      toInsert.push(
        this.categoryRepo.create({
          code,
          name,
          description: raw.description ? String(raw.description).trim() : null,
          isActive: this.toBoolean(raw.isActive, true),
        }),
      );
    });

    if (toInsert.length > 0) {
      await this.categoryRepo.save(toInsert);
      await this.auditLogsService.log({
        userId: userId ?? null,
        action: 'IMPORT_CATEGORIES',
        entityType: 'ITEM_CATEGORY',
        details: { totalRows: rows.length, successCount: toInsert.length, failedCount: errors.length },
      });
    }

    return {
      totalRows: rows.length,
      successCount: toInsert.length,
      failedCount: rows.length - toInsert.length,
      errors,
    };
  }

  // ==================== IMPORT SUPPLIERS ====================
  async importSuppliers(
    file: Express.Multer.File,
    userId?: string,
  ): Promise<ImportResult> {
    const rows = this.parseFile(file);
    const errors: ImportRowError[] = [];
    const seenCodes = new Set<string>();
    const toInsert: Supplier[] = [];

    const existing = await this.supplierRepo.find({ select: ['code'] });
    const existingCodes = new Set(existing.map((s) => s.code.toUpperCase()));

    rows.forEach((raw, idx) => {
      const rowNum = idx + 2;
      const rowErrors: ImportRowError[] = [];
      const code = String(raw.code ?? '').trim().toUpperCase();
      const name = String(raw.name ?? '').trim();

      if (!code) rowErrors.push({ row: rowNum, field: 'code', message: 'Thiếu mã NCC (code)' });
      if (!name) rowErrors.push({ row: rowNum, field: 'name', message: 'Thiếu tên NCC (name)' });
      if (code && seenCodes.has(code)) {
        rowErrors.push({ row: rowNum, field: 'code', message: `Mã "${code}" bị trùng trong file` });
      } else if (code && existingCodes.has(code)) {
        rowErrors.push({ row: rowNum, field: 'code', message: `Mã "${code}" đã tồn tại trong DB` });
      }

      const qualityScore = this.toNumberInRange(raw.qualityScore, 'qualityScore', rowNum, 0, 100, 0, rowErrors);
      const onTimeDeliveryRate = this.toNumberInRange(raw.onTimeDeliveryRate, 'onTimeDeliveryRate', rowNum, 0, 100, 0, rowErrors);
      const avgLeadTimeDays = Math.round(
        this.toNumberInRange(raw.avgLeadTimeDays, 'avgLeadTimeDays', rowNum, 0, 365, 0, rowErrors),
      );
      const capacityScore = this.toNumberInRange(raw.capacityScore, 'capacityScore', rowNum, 0, 100, 0, rowErrors);

      if (rowErrors.length > 0) {
        errors.push(...rowErrors);
        return;
      }

      seenCodes.add(code);
      toInsert.push(
        this.supplierRepo.create({
          code,
          name,
          country: raw.country ? String(raw.country).trim() : 'Vietnam',
          isDomestic: this.toBoolean(raw.isDomestic, true),
          contactEmail: raw.contactEmail ? String(raw.contactEmail).trim() : null,
          contactPhone: raw.contactPhone ? String(raw.contactPhone).trim() : null,
          qualityScore,
          onTimeDeliveryRate,
          avgLeadTimeDays,
          capacityScore,
          isActive: this.toBoolean(raw.isActive, true),
        }),
      );
    });

    if (toInsert.length > 0) {
      await this.supplierRepo.save(toInsert);
      await this.auditLogsService.log({
        userId: userId ?? null,
        action: 'IMPORT_SUPPLIERS',
        entityType: 'SUPPLIER',
        details: { totalRows: rows.length, successCount: toInsert.length, failedCount: rows.length - toInsert.length },
      });
    }

    return {
      totalRows: rows.length,
      successCount: toInsert.length,
      failedCount: rows.length - toInsert.length,
      errors,
    };
  }

  // ==================== IMPORT PROCUREMENT ITEMS ====================
  async importItems(
    file: Express.Multer.File,
    userId?: string,
  ): Promise<ImportResult> {
    const rows = this.parseFile(file);
    const errors: ImportRowError[] = [];
    const seenCodes = new Set<string>();
    const toInsert: ProcurementItem[] = [];

    const [existingItems, categories, suppliers] = await Promise.all([
      this.itemRepo.find({ select: ['code'] }),
      this.categoryRepo.find({ select: ['id', 'code'] }),
      this.supplierRepo.find({ select: ['id', 'code'] }),
    ]);

    const existingItemCodes = new Set(existingItems.map((i) => i.code.toUpperCase()));
    const categoryMap = new Map(categories.map((c) => [c.code.toUpperCase(), c.id]));
    const supplierMap = new Map(suppliers.map((s) => [s.code.toUpperCase(), s.id]));

    rows.forEach((raw, idx) => {
      const rowNum = idx + 2;
      const rowErrors: ImportRowError[] = [];
      const code = String(raw.code ?? '').trim().toUpperCase();
      const name = String(raw.name ?? '').trim();
      const categoryCode = String(raw.categoryCode ?? '').trim().toUpperCase();
      const primarySupplierCode = String(raw.primarySupplierCode ?? '').trim().toUpperCase();

      if (!code) rowErrors.push({ row: rowNum, field: 'code', message: 'Thiếu mã hàng hóa (code)' });
      if (!name) rowErrors.push({ row: rowNum, field: 'name', message: 'Thiếu tên hàng hóa (name)' });
      if (code && seenCodes.has(code)) {
        rowErrors.push({ row: rowNum, field: 'code', message: `Mã "${code}" bị trùng trong file` });
      } else if (code && existingItemCodes.has(code)) {
        rowErrors.push({ row: rowNum, field: 'code', message: `Mã "${code}" đã tồn tại trong DB` });
      }

      const categoryId = categoryMap.get(categoryCode);
      if (!categoryId) {
        rowErrors.push({
          row: rowNum,
          field: 'categoryCode',
          message: `Không tìm thấy nhóm hàng "${categoryCode}"`,
        });
      }

      let primarySupplierId: string | null = null;
      if (primarySupplierCode) {
        const foundSupplierId = supplierMap.get(primarySupplierCode);
        if (!foundSupplierId) {
          rowErrors.push({
            row: rowNum,
            field: 'primarySupplierCode',
            message: `Không tìm thấy nhà cung cấp "${primarySupplierCode}"`,
          });
        } else {
          primarySupplierId = foundSupplierId;
        }
      }

      const productionImpactScore = Math.round(
        this.toNumberInRange(raw.productionImpactScore, 'productionImpactScore', rowNum, 1, 5, 3, rowErrors),
      );

      if (rowErrors.length > 0) {
        errors.push(...rowErrors);
        return;
      }

      seenCodes.add(code);
      toInsert.push(
        this.itemRepo.create({
          code,
          name,
          categoryId: categoryId!,
          unit: raw.unit ? String(raw.unit).trim() : 'unit',
          isCriticalToProduction: this.toBoolean(raw.isCriticalToProduction, false),
          productionImpactScore,
          primarySupplierId,
          status: raw.status ? String(raw.status).trim().toUpperCase() : 'ACTIVE',
        }),
      );
    });

    if (toInsert.length > 0) {
      await this.itemRepo.save(toInsert);
      await this.auditLogsService.log({
        userId: userId ?? null,
        action: 'IMPORT_ITEMS',
        entityType: 'PROCUREMENT_ITEM',
        details: { totalRows: rows.length, successCount: toInsert.length, failedCount: rows.length - toInsert.length },
      });
    }

    return {
      totalRows: rows.length,
      successCount: toInsert.length,
      failedCount: rows.length - toInsert.length,
      errors,
    };
  }
}