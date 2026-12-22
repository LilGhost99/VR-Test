// Voices of the people riding with you (crew.js). No words, only the shape of them: the text is on the plate.
import { audio } from './audio.js';
import { voice } from './sfx_touch.js';

const VOWELS = [[640, 1190], [440, 1900], [360, 820], [530, 1650], [720, 1300]];
export const sfx = {
  /** One syllable of talk. pitch 1 = grown man. mood: 'calm' | 'scared' | 'whisper'. */
  syllable(p, pitch, mood, last) {
    const f = 128 * pitch * (0.92 + Math.random() * 0.2) * (mood === 'scared' ? 1.35 : 1), a = VOWELS[Math.floor(Math.random() * VOWELS.length)], b = VOWELS[Math.floor(Math.random() * VOWELS.length)];
    const d = 0.09 + Math.random() * 0.05;
    voice(p, { contour: [[0, f], [d * 0.4, f * (mood === 'scared' ? 1.22 : 1.08)], [d + (last ? 0.1 : 0), f * (last ? 0.78 : 0.96)]], v0: a, v1: b, gain: mood === 'whisper' ? 0.3 : 0.5, breath: mood === 'whisper' ? 0.7 : 0.16, rough: mood === 'scared' ? 45 : 0 });
  },
  /** Down the hall, cut short. */
  scream(p, pitch) {
    const f = 270 * pitch;
    voice(p, { contour: [[0, f], [0.09, f * 2.1], [0.42, f * 2.3], [0.62, f * 1.2]], v0: [880, 1500], v1: [760, 1250], gain: 2.6, rough: 120, breath: 0.4 });
  },
};
