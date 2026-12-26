import { expect, it } from 'vitest';
import { uniqueSlug } from './slugs';

it('makes an address from a name', () => {
	expect(uniqueSlug('Drift or Fade (Opus 5.5)', [])).toBe('drift-or-fade-opus-5-5');
	expect(uniqueSlug('Größe & Güte', [])).toBe('gro-e-gute');
	expect(uniqueSlug('株', [])).toBe('untitled');
});

it('avoids addresses that are in use', () => {
	expect(uniqueSlug('Momentum', ['momentum', 'momentum-2'])).toBe('momentum-3');
	expect(uniqueSlug('New', [])).toBe('new-2');
});
