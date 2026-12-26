/** Not available, because a page has this address. */
const RESERVED = 'new';

/** The part of a page's address that stands for `name`, different from all in `taken`. */
export function uniqueSlug(name: string, taken: string[]): string {
	const base =
		name
			.normalize('NFKD')
			.replace(/\p{M}/gu, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.slice(0, 64)
			.replace(/^-|-$/g, '') || 'untitled';
	const used = new Set([RESERVED, ...taken]);
	let slug = base;
	for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
	return slug;
}
