/** Claude models a portfolio can be managed by, most capable first. */
export const MODELS = [
	{ id: 'claude-fable-5-2', name: 'Claude Fable 5.2' },
	{ id: 'claude-opus-5-6', name: 'Claude Opus 5.6' },
	{ id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
	{ id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6' },
	{ id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' }
] as const;

export const DEFAULT_MODEL = 'claude-opus-5-6';

export function modelName(id: string): string {
	return MODELS.find((m) => m.id === id)?.name ?? id;
}
