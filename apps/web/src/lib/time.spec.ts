import { formatDateTime } from './time';

describe('formatDateTime', () => {
  it('formats UTC instants in Vietnam time (+07)', () => {
    expect(formatDateTime('2026-12-02T01:30:00Z')).toBe('02/12/2026 08:30');
  });

  it('crosses the date boundary correctly', () => {
    expect(formatDateTime(new Date('2026-12-02T18:15:00Z'))).toBe('03/12/2026 01:15');
  });
});
