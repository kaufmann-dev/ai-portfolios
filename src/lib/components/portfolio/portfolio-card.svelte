<script lang="ts">
	import { resolve } from '$app/paths';
	import SignedValue from '#lib/components/signed-value.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { formatDate, formatDay } from '#lib/format.js';
	import { describeReviewState, type ReviewState } from '#lib/runs.js';
	import LineKey from './line-key.svelte';
	import Sparkline from './sparkline.svelte';

	let {
		portfolio: p
	}: {
		portfolio: {
			slug: string;
			name: string;
			strategy: string;
			model: string;
			/** Null before the first positions. */
			since: string | null;
			totalReturn: number;
			lastDayReturn: number;
			marketReturn: number | null;
			index: number[];
			marketIndex: number[] | null;
			ordersDue: string | null;
			state: ReviewState;
		};
	} = $props();
</script>

<article class="relative flex h-full flex-col gap-3 rounded-lg bg-card p-4 hover:tint-muted">
	<header class="flex items-start justify-between gap-3">
		<div class="min-w-0">
			<h2 class="truncate text-sm font-medium">
				<a href={resolve('/portfolios/[slug]', { slug: p.slug })} class="stretched-link">
					{p.name}
				</a>
			</h2>
			<p class="truncate text-xs text-muted-foreground">
				{p.strategy === p.name ? '' : `${p.strategy} · `}{p.model}
			</p>
		</div>
		{#if p.ordersDue}
			<Badge variant="warning">Orders for {formatDay(p.ordersDue)}</Badge>
		{/if}
	</header>
	{#if p.since}
		<div class="flex items-end justify-between gap-6">
			<div class="shrink-0">
				<p class="text-3xl font-medium"><SignedValue value={p.totalReturn} /></p>
				<p class="text-xs text-muted-foreground">
					<LineKey of="portfolio" /> since {formatDate(p.since)}
				</p>
				{#if p.marketReturn !== null}
					<p class="text-xs text-muted-foreground">
						<LineKey of="market" /> S&amp;P 500 <SignedValue value={p.marketReturn} />
					</p>
				{/if}
			</div>
			{#if p.index.length > 1}
				<Sparkline portfolio={p.index} market={p.marketIndex} class="h-16 min-w-0 flex-1" />
			{/if}
		</div>
	{:else}
		<p class="text-sm text-muted-foreground">No positions yet</p>
	{/if}
	<footer class="mt-auto flex flex-wrap justify-between gap-x-4 text-xs text-muted-foreground">
		<span>{describeReviewState(p.state)}</span>
		{#if p.since}<span>Last day <SignedValue value={p.lastDayReturn} /></span>{/if}
	</footer>
</article>
