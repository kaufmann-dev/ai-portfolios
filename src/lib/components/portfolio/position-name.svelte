<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import type { Side } from '#lib/server/portfolio/types.js';

	/** The first cell of a position's row, which opens the reasoning below it. */
	let {
		ticker,
		name,
		side,
		controls,
		open = $bindable()
	}: {
		ticker: string;
		name: string | undefined;
		side: Side;
		controls: string;
		open: boolean;
	} = $props();
</script>

<button
	type="button"
	class="flex w-full min-w-0 items-center gap-1.5 rounded-sm text-left pointer-coarse:min-h-11"
	aria-expanded={open}
	aria-controls={controls}
	onclick={() => (open = !open)}
>
	<ChevronRight class={['size-4 shrink-0 text-muted-foreground', open && 'rotate-90']} />
	<span class="font-medium">{ticker}</span>
	{#if side === 'short'}<Badge variant="secondary">Short</Badge>{/if}
	{#if name}<span class="truncate text-xs text-muted-foreground">{name}</span>{/if}
</button>
