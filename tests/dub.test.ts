import { describe, expect, it } from 'vitest';
import { availableTime, pickVoice, speechRate } from '../src/subtitles/dub';

const segs = [
  { id: 0, start: 0, end: 2, textEn: 'a', textVi: 'một' },
  { id: 1, start: 2, end: 3, textEn: 'b', textVi: '' }, // merged into the previous line by YouTube
  { id: 2, start: 5, end: 6, textEn: 'c', textVi: 'ba' },
];

describe('availableTime', () => {
  it('runs until the next spoken line, across silent ones and gaps', () => expect(availableTime(segs, 0)).toBe(5));
  it('never less than the line itself', () => expect(availableTime([{ id: 0, start: 0, end: 4, textEn: 'x' }, { id: 1, start: 2, end: 5, textEn: 'y', textVi: 'y' }], 0)).toBe(4));
  it('gives the last line 1 s of slack', () => expect(availableTime(segs, 2)).toBe(2));
});

describe('speechRate', () => {
  it('stays at 1 when the line fits', () => expect(speechRate(28, 14, 3, 1)).toBe(1));
  it('speeds up to fit', () => expect(speechRate(42, 14, 2, 1)).toBe(1.5));
  it('scales with video playback rate', () => expect(speechRate(28, 14, 3, 2)).toBeCloseTo(4 / 3));
  it('caps at 1.8', () => expect(speechRate(140, 14, 1, 1)).toBe(1.8));
});

describe('pickVoice', () => {
  const v = (name: string, lang: string, def = false) => ({ name, lang, default: def }) as SpeechSynthesisVoice;
  it('prefers the default Vietnamese voice', () =>
    expect(pickVoice([v('Albert', 'en-US', true), v('Linh', 'vi-VN'), v('Linh (Nâng cao)', 'vi-VN', true)])?.name).toBe('Linh (Nâng cao)'));
  it('accepts vi_VN style tags', () => expect(pickVoice([v('An', 'vi_VN')])?.name).toBe('An'));
  it('undefined without Vietnamese', () => expect(pickVoice([v('Albert', 'en-US')])).toBeUndefined());
});

import { splitText } from '../src/subtitles/cloud';
describe('splitText', () => {
  it('keeps short text whole', () => expect(splitText(' xin  chào ')).toEqual(['xin chào']));
  it('splits on words under the limit', () => {
    const parts = splitText('một hai ba bốn năm', 8);
    expect(parts).toEqual(['một hai', 'ba bốn', 'năm']);
    expect(parts.every((p) => p.length <= 8)).toBe(true);
  });
});

import { phonemeIds, wav } from '../src/shared/piper';
describe('piper', () => {
  const map = { '^': [1], _: [0], $: [2], a: [14], ˈ: [120] };
  it('wraps phonemes with ^ … $ and pads each with _, dropping unknown ones', () =>
    expect(phonemeIds(['ˈ', 'a', '?'], map)).toEqual([1, 120, 0, 14, 0, 2]));
  it('writes a 16-bit mono WAV header', async () => {
    const b = new DataView(await wav(Float32Array.from([0, 1, -1]), 22050).arrayBuffer());
    expect([b.byteLength, b.getUint32(24, true), b.getInt16(46, true), b.getInt16(48, true)]).toEqual([50, 22050, 32767, -32767]);
  });
});
