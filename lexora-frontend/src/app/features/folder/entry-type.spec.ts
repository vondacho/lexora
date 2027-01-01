import { rateOf, typeNamedBy } from './entry-type';

describe('type of an entry', () => {
  it('is named by the wording', () => {
    expect(typeNamedBy('Consultation')).toBe('consultation');
    expect(typeNamedBy('Séance de médiation')).toBe('consultation');
    expect(typeNamedBy('Entretien téléphonique')).toBe('interview');
    expect(typeNamedBy('correspondance avec l’avocat')).toBe('correspondence');
    expect(typeNamedBy('Lettre à Me Blanc')).toBe('correspondence');
    expect(typeNamedBy('Timbres')).toBeNull();
    expect(typeNamedBy('')).toBeNull();
  });

  it('gives the rate of the settings, the standard one when it has none', () => {
    const settings = { meetingHourlyRate: 200, standardHourlyRate: 150, interviewHourlyRate: 0, vatRatePercent: 8.1 };
    expect(rateOf('consultation', settings)).toBe(200);
    expect(rateOf('interview', settings)).toBe(0);
    expect(rateOf('correspondence', settings)).toBe(150);
    expect(rateOf('other', settings)).toBe(150);
  });
});
