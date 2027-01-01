import {
  CalculateAlignmentGapDto,
  DecisionGateDto,
  InventoryCheckDto,
  KraljicRelativeDto,
  TcoSimulateDto,
} from './dto/procurefit.dto';

export class ProcureFitCalculator {
  // 1. Ma trận Kraljic tương đối theo danh mục
  static computeRelativeKraljic(dto: KraljicRelativeDto) {
    const items = dto.items;
    const spends = items
      .map((i) => i.unitPrice * i.annualQty)
      .sort((a, b) => a - b);

    return items.map((item) => {
      const spend = item.unitPrice * item.annualQty;
      const rankSpend =
        spends.length <= 1 ? 1 : spends.indexOf(spend) / (spends.length - 1);

      const critScore =
        item.criticality === 'High'
          ? 95
          : item.criticality === 'Medium'
            ? 60
            : 25;
      const profitImpact = Math.round(rankSpend * 55 + critScore * 0.45);

      const supplierScore =
        item.supplierCount === 1
          ? 95
          : item.supplierCount === 2
            ? 65
            : item.supplierCount <= 4
              ? 40
              : 20;
      const leadTimeScore = Math.min(
        100,
        Math.round((item.leadTimeDays / 45) * 100),
      );
      const riskInput =
        item.supplyRisk === 'High'
          ? 90
          : item.supplyRisk === 'Medium'
            ? 55
            : 20;
      const supplyRisk = Math.round(
        supplierScore * 0.4 + leadTimeScore * 0.25 + riskInput * 0.35,
      );

      let category: 'Strategic' | 'Leverage' | 'Bottleneck' | 'Non-critical' =
        'Non-critical';
      if (profitImpact >= 55 && supplyRisk >= 55) category = 'Strategic';
      else if (profitImpact >= 55 && supplyRisk < 55) category = 'Leverage';
      else if (profitImpact < 55 && supplyRisk >= 55) category = 'Bottleneck';

      return { ...item, spend, profitImpact, supplyRisk, category };
    });
  }

  // 2. Alignment Gap đa phòng ban
  static computeAlignmentGap(dto: CalculateAlignmentGapDto) {
    const dims: Array<keyof CalculateAlignmentGapDto['finance']> = [
      'leverage',
      'supplyRisk',
      'marketOpp',
      'priceVol',
    ];

    const details = dims.map((d) => {
      const scores = [dto.finance[d], dto.ops[d], dto.procurement[d]];
      const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
      const spread = Math.max(...scores) - Math.min(...scores);
      return {
        dimension: d,
        avg: Number(avg.toFixed(2)),
        spread,
        isConflict: spread >= 2,
      };
    });

    const avgSpread = Number(
      (details.reduce((s, x) => s + x.spread, 0) / details.length).toFixed(2),
    );
    const conflicts = details.filter((x) => x.isConflict);

    return {
      details,
      avgSpread,
      conflictCount: conflicts.length,
      conflicts,
    };
  }

  // 3. TCO, Switching Cost & Điểm hòa vốn
  static computeTco(dto: TcoSimulateDto) {
    const Q = dto.annualQty;
    if (Q <= 0) {
      return { status: 'unavailable' as const, reason: 'annualQty must be greater than zero.' };
    }
    if (dto.unitPrice <= 0) {
      return { status: 'unavailable' as const, reason: 'unitPrice must be greater than zero.' };
    }
    const D = Q / 365;
    const pGlobal = dto.unitPrice;
    const pLocal = pGlobal * (1 + dto.localDeltaPct / 100);
    const alpha = Math.min(1, Math.max(0, dto.localSharePct / 100));
    const holdRate = dto.holdRatePct / 100;

    // Kịch bản A: Single + Global
    const purchaseA = Q * pGlobal;
    const holdingA =
      (dto.leadTimeGlobalDays + dto.safetyStockADays) * D * pGlobal * holdRate;
    const adminA = 1 * dto.adminPerSupplier;
    const riskA = dto.probA * dto.daysA * dto.downtimePerDay;
    const tcoA = purchaseA + holdingA + adminA + riskA;

    // Kịch bản B: Dual/Multiple + Hybrid
    const purchaseB = Q * (1 - alpha) * pGlobal + Q * alpha * pLocal;
    const avgLtB =
      (1 - alpha) * dto.leadTimeGlobalDays + alpha * dto.leadTimeLocalDays;
    const avgPriceB = purchaseB / Q;
    const holdingB =
      (avgLtB + dto.safetyStockBDays) * D * avgPriceB * holdRate;
    const adminB = 2 * dto.adminPerSupplier;
    const riskB = dto.probB * dto.daysB * dto.downtimePerDay;
    const tcoB = purchaseB + holdingB + adminB + riskB;

    const switchingCost = dto.swQa + dto.swTrial + dto.swAudit;
    const netDelta = tcoB - tcoA;
    const premiumPct = tcoA !== 0 ? (netDelta / tcoA) * 100 : null;
    const paybackMonths =
      netDelta < 0 ? Number(((switchingCost / Math.abs(netDelta)) * 12).toFixed(1)) : null;

    const otherSaving = holdingA - holdingB + (adminA - adminB) + (riskA - riskB);
    const beLocalPremium =
      Q * alpha !== 0
        ? ((otherSaving / (Q * alpha)) / pGlobal) * 100
        : null;

    const nonRiskDiff =
      purchaseB - purchaseA + (holdingB - holdingA) + (adminB - adminA);
    const outageReduction = dto.probA * dto.daysA - dto.probB * dto.daysB;
    const beDowntime =
      outageReduction !== 0 ? nonRiskDiff / outageReduction : null;

    const calculatedValues = [
      purchaseA, holdingA, adminA, riskA, tcoA,
      purchaseB, holdingB, adminB, riskB, tcoB,
      switchingCost, netDelta, beLocalPremium, beDowntime,
      ...(premiumPct === null ? [] : [premiumPct]),
      ...(paybackMonths === null ? [] : [paybackMonths]),
    ];
    if (!calculatedValues.every((value) => value === null || Number.isFinite(value))) {
      return { status: 'unavailable' as const, reason: 'The inputs do not produce finite TCO results.' };
    }

    return {
      status: 'available' as const,
      scenarioA: { purchaseA, holdingA, adminA, riskA, tcoA },
      scenarioB: { purchaseB, holdingB, adminB, riskB, tcoB },
      switchingCost,
      netDelta,
      premiumPct: premiumPct === null ? null : Number(premiumPct.toFixed(2)),
      paybackMonths,
      beLocalPremiumPct: beLocalPremium === null ? null : Number(beLocalPremium.toFixed(2)),
      beDowntimeDay: beDowntime === null ? null : Math.round(beDowntime),
    };
  }

  // 4. Kiểm tra rủi ro tồn kho
  static computeInventoryCheck(dto: InventoryCheckDto) {
    const daily = dto.annualQty / 365;
    const ltDemand = daily * dto.leadTimeGlobalDays;
    const daysCover = daily > 0 ? dto.currentStock / daily : 0;
    const gapDays = dto.leadTimeGlobalDays - daysCover;
    return {
      daily: Number(daily.toFixed(2)),
      ltDemand: Math.round(ltDemand),
      daysCover: Number(daysCover.toFixed(1)),
      gapDays: Number(gapDays.toFixed(1)),
      isShort: gapDays > 0,
    };
  }

  // 5. Decision Gate (0–100%)
  static computeDecisionGate(dto: DecisionGateDto) {
    const daily = dto.annualQty / 365;
    const daysCover = daily > 0 ? dto.currentStock / daily : 0;
    const hasTco = dto.unitPrice > 0 && dto.annualQty > 0;
    const stockOk = daysCover >= dto.leadTimeGlobalDays;
    const hasVol =
      Boolean(dto.demandVolatility) && dto.demandVolatility !== 'Unknown';

    const checks = [
      { label: 'Alignment Gap', weight: 25, pass: dto.hasNoAlignmentConflict },
      { label: 'Nguồn O/T đã duyệt', weight: 20, pass: dto.hasAcceptedSourcedOT },
      { label: 'Dữ liệu TCO', weight: 20, pass: hasTco },
      { label: 'Tồn kho an toàn', weight: 20, pass: stockOk },
      { label: 'Biến động nhu cầu', weight: 15, pass: hasVol },
    ];

    const score = checks.reduce((sum, c) => sum + (c.pass ? c.weight : 0), 0);
    const status = score >= 80 ? 'GO' : score >= 50 ? 'HOLD' : 'ESCALATE';
    return { score, status, checks };
  }
}
