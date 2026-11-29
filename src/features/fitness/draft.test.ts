import { displayToKg } from '@/lib/fitness';

import { draftFrom, emptyDraft, parseDraft } from './draft';

const NOW = new Date('2026-11-28T12:00:00');

describe('body draft', () => {
  it('fills from the profile in the display unit', () => {
    const d = draftFrom({ birth_year: 1996, sex: 'female', height_cm: '165.1', activity_level: 'light' }, displayToKg(150, 'lb'), 'lb', NOW);
    expect(d).toMatchObject({ age: '30', sex: 'female', heightFt: '5', heightIn: '5', weight: '150', activity: 'light' });
  });

  it('parses to canonical units and keeps blanks as null', () => {
    expect(parseDraft({ ...emptyDraft, age: '30', heightCm: '180', weight: '80' }, 'kg')).toMatchObject({ age: 30, heightCm: 180, weightKg: 80 });
    expect(parseDraft({ ...emptyDraft, heightFt: '5', heightIn: '11', weight: '176.4' }, 'lb').heightCm).toBe(180.3);
    expect(parseDraft(emptyDraft, 'kg')).toMatchObject({ age: null, heightCm: null, weightKg: null });
  });

  it('marks garbage as NaN so validation can reject it', () => {
    expect(parseDraft({ ...emptyDraft, age: 'abc' }, 'kg').age).toBeNaN();
  });
});
