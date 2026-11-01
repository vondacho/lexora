import { groupedReference } from './tickets-panel';

describe('payment slip numbers', () => {
  it('groups QR references by five digits from the right, as printed', () => {
    expect(groupedReference('210000000003139471430009017')).toBe('21 00000 00003 13947 14300 09017');
    expect(groupedReference('RF18539007547034')).toBe('RF18539007547034');
    expect(groupedReference('12345')).toBe('12345');
    expect(groupedReference(undefined)).toBe('');
  });
});
