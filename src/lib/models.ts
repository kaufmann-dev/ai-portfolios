/** Claude models a portfolio can be managed by, most capable first. */
export const MODELS = [
	{ id: 'claude-fable-5-2', name: 'Claude Fable 5.2' },
	{ id: 'claude-opus-5-6', name: 'Claude Opus 5.6' },
	{ id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
	{ id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6' },
	{ id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' }
] as const;

export const DEFAULT_MODEL = 'claude-opus-5-6';

/** How much Claude thinks before it answers, least first. Every model above has all levels. */
export const EFFORTS = [
	{ id: 'low', name: 'Low' },
	{ id: 'medium', name: 'Medium' },
	{ id: 'high', name: 'High' },
	{ id: 'xhigh', name: 'Extra high' },
	{ id: 'max', name: 'Maximum' }
] as const;

export type Effort = (typeof EFFORTS)[number]['id'];

export const DEFAULT_EFFORT = 'high';

/** Such as `Claude Opus 5.6 with high reasoning`. */
export function modelWithEffort(model: string, effort: Effort): string {
	return `${modelName(model)} with ${EFFORTS.find((e) => e.id === effort)!.name.toLowerCase()} reasoning`;
}

export function modelName(id: string): string {
	return MODELS.find((m) => m.id === id)?.name ?? id;
}
