import { describe, expect, it } from 'vitest';
import { mergeShort, parseJson3, pickTrack } from '../src/captions/parse';

describe('pickTrack', () => {
  const asr = { baseUrl: 'a', languageCode: 'en', kind: 'asr' };
  const human = { baseUrl: 'h', languageCode: 'en-US' };
  const fr = { baseUrl: 'f', languageCode: 'fr' };
  it('prefers creator captions', () => expect(pickTrack([asr, human, fr])).toBe(human));
  it('falls back to auto captions', () => expect(pickTrack([fr, asr])).toBe(asr));
  it('falls back to any language: YouTube translates it', () => expect(pickTrack([fr])).toBe(fr));
  it('prefers the spoken language over other non-English tracks', () => {
    const jaAsr = { baseUrl: 'j', languageCode: 'ja', kind: 'asr' };
    const jaHuman = { baseUrl: 'jh', languageCode: 'ja' };
    expect(pickTrack([fr, jaAsr])).toBe(jaAsr);
    expect(pickTrack([fr, jaHuman, jaAsr])).toBe(jaHuman);
    expect(pickTrack([fr, jaHuman], 'ja-JP')).toBe(jaHuman);
  });
  it('null without tracks', () => expect(pickTrack([])).toBeNull());
});

describe('parseJson3', () => {
  it('skips empty events, joins segs, clamps overlap', () => {
    const segs = parseJson3({
      events: [
        { tStartMs: 0, dDurationMs: 5000, segs: [{ utf8: 'Hello' }, { utf8: ' world' }] },
        { tStartMs: 2000, dDurationMs: 10, segs: [{ utf8: '\n' }] },
        { tStartMs: 3000, dDurationMs: 2000, segs: [{ utf8: 'next\nline' }] },
        { tStartMs: 6000 },
      ],
    });
    expect(segs).toEqual([
      { id: 0, start: 0, end: 3, textEn: 'Hello world' },
      { id: 1, start: 3, end: 5, textEn: 'next line' },
    ]);
  });

  it('pairs the tlang=vi track by start time', () => {
    const en = {
      events: [
        { tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: 'the last' }] },
        { tStartMs: 2000, dDurationMs: 1000, segs: [{ utf8: 'release.' }] },
        { tStartMs: 3000, dDurationMs: 1000, segs: [{ utf8: 'Missing.' }] },
      ],
    };
    const vi = {
      events: [
        { tStartMs: 0, segs: [{ utf8: 'bản phát hành cuối' }] },
        { tStartMs: 2000, segs: [{ utf8: '' }] },
      ],
    };
    expect(parseJson3(en, vi).map((s) => s.textVi)).toEqual(['bản phát hành cuối', '', '']);
  });
});

describe('mergeShort', () => {
  it('merges short contiguous segments and renumbers', () => {
    const out = mergeShort([
      { id: 0, start: 0, end: 0.8, textEn: 'Hi.', textVi: 'Chào bạn khỏe không?' },
      { id: 1, start: 0.8, end: 3, textEn: 'How are you?', textVi: '' },
      { id: 2, start: 3, end: 3.5, textEn: 'Fine.' },
      { id: 3, start: 10, end: 12, textEn: 'Later.' },
    ]);
    expect(out).toEqual([
      { id: 0, start: 0, end: 3, textEn: 'Hi. How are you?', textVi: 'Chào bạn khỏe không?' },
      { id: 1, start: 3, end: 3.5, textEn: 'Fine.' }, // gap too large to merge
      { id: 2, start: 10, end: 12, textEn: 'Later.' },
    ]);
  });
});

import { originalAudioLang } from '../src/captions/parse';

describe('originalAudioLang', () => {
  it('ignores auto-dubbed tracks', () => {
    expect(
      originalAudioLang([
        { audioTrack: { id: 'en-US.10', audioIsDefault: false, isAutoDubbed: true } },
        {},
        { audioTrack: { id: 'vi.4', audioIsDefault: true } },
      ]),
    ).toBe('vi');
  });
  it('is null for single-track videos', () => expect(originalAudioLang([{}, {}])).toBeNull());
});

import { cuesToSegments } from '../src/captions/parse';
describe('cuesToSegments', () => {
  it('sorts, trims, drops empty and repeated cues, clamps overlaps', () => {
    const segs = cuesToSegments([
      { start: 4, end: 7, text: 'second  line' },
      { start: 0, end: 5, text: ' first line ' },
      { start: 7, end: 9, text: '' },
      { start: 7, end: 10, text: 'second line' },
    ]);
    expect(segs.map((s) => [s.id, s.start, s.end, s.textEn])).toEqual([
      [0, 0, 4, 'first line'],
      [1, 4, 7, 'second line'],
    ]);
  });
});
