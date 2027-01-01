import { describe, expect, it } from 'vitest';
import { formatProcureFitApiError } from './procurefit-data';

describe('formatProcureFitApiError', () => {
  it('exposes allow-listed TCO DTO validation details', () => {
    const message = formatProcureFitApiError('/tco/simulate', 400, {
      message: [
        'leadTimeGlobalDays must not be less than 0',
        'localSharePct must not be greater than 100',
        'unknownField must not be less than 0',
      ],
    });

    expect(message).toContain('leadTimeGlobalDays must not be less than 0');
    expect(message).toContain('localSharePct must not be greater than 100');
    expect(message).not.toContain('unknownField');
  });
});
