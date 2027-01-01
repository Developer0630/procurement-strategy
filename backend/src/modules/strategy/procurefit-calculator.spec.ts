import { TcoSimulateDto } from './dto/procurefit.dto';
import { ProcureFitCalculator } from './procurefit-calculator';

const baseDto: TcoSimulateDto = {
  itemId: '4e4dcb2e-3bba-4c50-9b11-4a7b870f4c9b',
  period: '2027-Q1',
  unitPrice: 100,
  annualQty: 365,
  leadTimeGlobalDays: 10,
  localSharePct: 30,
  localDeltaPct: 20,
  leadTimeLocalDays: 5,
  holdRatePct: 10,
  safetyStockADays: 2,
  safetyStockBDays: 3,
  adminPerSupplier: 7,
  downtimePerDay: 100,
  probA: 0.2,
  daysA: 4,
  probB: 0.1,
  daysB: 3,
  swQa: 10,
  swTrial: 20,
  swAudit: 30,
};

describe('ProcureFitCalculator.computeTco', () => {
  it('calculates both annual TCO scenarios from the requested formula without adding switching cost', () => {
    const result = ProcureFitCalculator.computeTco(baseDto);

    expect(result.status).toBe('available');
    if (result.status !== 'available') throw new Error('Expected available TCO result.');
    expect(result.scenarioA).toEqual({
      purchaseA: 36500,
      holdingA: 120,
      adminA: 7,
      riskA: 80,
      tcoA: 36707,
    });
    expect(result.scenarioB.purchaseB).toBe(38690);
    expect(result.scenarioB.holdingB).toBeCloseTo(121.9, 10);
    expect(result.scenarioB.adminB).toBe(14);
    expect(result.scenarioB.riskB).toBeCloseTo(30, 10);
    expect(result.scenarioB.tcoB).toBeCloseTo(38855.9, 10);
    expect(result.switchingCost).toBe(60);
    expect(result.scenarioA.tcoA).not.toBe(result.scenarioA.tcoA + result.switchingCost);
    expect(result.netDelta).toBeCloseTo(result.scenarioB.tcoB - result.scenarioA.tcoA, 10);
  });

  it('calculates payback only when scenario B has lower annual TCO', () => {
    const saving = ProcureFitCalculator.computeTco({
      ...baseDto,
      localSharePct: 0,
      localDeltaPct: 0,
      holdRatePct: 0,
      adminPerSupplier: 0,
      probA: 1,
      daysA: 20,
      probB: 0,
      daysB: 0,
      downtimePerDay: 100,
    });
    const noSaving = ProcureFitCalculator.computeTco(baseDto);

    expect(saving.status).toBe('available');
    if (saving.status !== 'available') throw new Error('Expected available TCO result.');
    expect(saving.paybackMonths).toBe(0.4);
    expect(noSaving.status).toBe('available');
    if (noSaving.status !== 'available') throw new Error('Expected available TCO result.');
    expect(noSaving.paybackMonths).toBeNull();
  });

  it('calculates premium percentage for positive and negative deltas and keeps zero-TCO-A outputs finite', () => {
    const positivePremium = ProcureFitCalculator.computeTco(baseDto);
    const savingInputs = {
      ...baseDto,
      localSharePct: 0,
      localDeltaPct: 0,
      holdRatePct: 0,
      adminPerSupplier: 0,
      probA: 1,
      daysA: 20,
      probB: 0,
      daysB: 0,
      downtimePerDay: 100,
    };
    const negativePremium = ProcureFitCalculator.computeTco(savingInputs);
    const zeroTcoA = ProcureFitCalculator.computeTco({
      ...baseDto,
      adminPerSupplier: -36700,
    });

    expect(positivePremium.status).toBe('available');
    expect(negativePremium.status).toBe('available');
    expect(zeroTcoA.status).toBe('available');
    if (
      positivePremium.status !== 'available' ||
      negativePremium.status !== 'available' ||
      zeroTcoA.status !== 'available'
    ) {
      throw new Error('Expected available TCO results.');
    }

    expect(positivePremium.premiumPct).toBeCloseTo(
      ((positivePremium.scenarioB.tcoB - positivePremium.scenarioA.tcoA) /
        positivePremium.scenarioA.tcoA) * 100,
      2,
    );
    expect(positivePremium.premiumPct).toBeGreaterThan(0);
    expect(negativePremium.premiumPct).toBeCloseTo(
      ((negativePremium.scenarioB.tcoB - negativePremium.scenarioA.tcoA) /
        negativePremium.scenarioA.tcoA) * 100,
      2,
    );
    expect(negativePremium.premiumPct).toBeLessThan(0);

    expect(zeroTcoA.scenarioA.tcoA).toBe(0);
    expect(zeroTcoA.premiumPct).toBeNull();
    expect(Number.isFinite(zeroTcoA.netDelta)).toBe(true);
    expect(zeroTcoA.netDelta).toBeCloseTo(
      zeroTcoA.scenarioB.tcoB - zeroTcoA.scenarioA.tcoA,
      10,
    );
    expect(zeroTcoA.paybackMonths).toBe(
      Number(((zeroTcoA.switchingCost / Math.abs(zeroTcoA.netDelta)) * 12).toFixed(1)),
    );
    expect(Number.isFinite(zeroTcoA.beLocalPremiumPct)).toBe(true);
    expect(Number.isFinite(zeroTcoA.beDowntimeDay)).toBe(true);
  });

  it('calculates the local premium and downtime break-even formulas and reports zero denominators unavailable', () => {
    const result = ProcureFitCalculator.computeTco(baseDto);
    const zeroLocalShare = ProcureFitCalculator.computeTco({ ...baseDto, localSharePct: 0 });
    const zeroOutageReduction = ProcureFitCalculator.computeTco({
      ...baseDto,
      probA: 0.1,
      daysA: 3,
      probB: 0.1,
      daysB: 3,
    });

    expect(result.status).toBe('available');
    if (result.status !== 'available') throw new Error('Expected available TCO result.');
    expect(result.beLocalPremiumPct).toBeCloseTo(
      ((((result.scenarioA.holdingA - result.scenarioB.holdingB) +
        (result.scenarioA.adminA - result.scenarioB.adminB) +
        (result.scenarioA.riskA - result.scenarioB.riskB)) /
        (baseDto.annualQty * 0.3)) /
        baseDto.unitPrice) *
        100,
      2,
    );
    expect(result.beDowntimeDay).toBe(Math.round(
      ((result.scenarioB.purchaseB - result.scenarioA.purchaseA) +
        (result.scenarioB.holdingB - result.scenarioA.holdingA) +
        (result.scenarioB.adminB - result.scenarioA.adminA)) /
        ((baseDto.probA * baseDto.daysA) - (baseDto.probB * baseDto.daysB)),
    ));
    expect(zeroLocalShare.status).toBe('available');
    if (zeroLocalShare.status !== 'available') throw new Error('Expected available TCO result.');
    expect(zeroLocalShare.beLocalPremiumPct).toBeNull();
    expect(zeroOutageReduction.status).toBe('available');
    if (zeroOutageReduction.status !== 'available') throw new Error('Expected available TCO result.');
    expect(zeroOutageReduction.beDowntimeDay).toBeNull();
  });

  it('returns unavailable for zero quantity or price rather than calculating fallback values', () => {
    expect(ProcureFitCalculator.computeTco({ ...baseDto, annualQty: 0 })).toEqual({
      status: 'unavailable',
      reason: 'annualQty must be greater than zero.',
    });
    expect(ProcureFitCalculator.computeTco({ ...baseDto, unitPrice: 0 })).toEqual({
      status: 'unavailable',
      reason: 'unitPrice must be greater than zero.',
    });
  });
});
