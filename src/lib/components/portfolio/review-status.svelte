<script lang="ts">
	import { resolve } from '$app/paths';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { describeReviewState, type ReviewState } from '#lib/runs.js';

	/** Where a portfolio stands with its reviews, and what went wrong with the last one. */
	let {
		slug,
		state,
		failure
	}: {
		slug: string;
		state: ReviewState;
		failure: { id: number; error: string | null } | null;
	} = $props();

	const wait = $derived(state.kind === 'waiting' ? state.for : null);
	const openId = $derived('id' in state ? state.id : null);
	const link = 'font-medium underline-offset-4 hover:underline';
</script>

<div class="flex flex-col gap-1 rounded-lg bg-card px-4 py-3 text-sm">
	<p class="flex flex-wrap items-center gap-x-3 gap-y-1">
		{#if state.kind === 'running'}<Spinner />{/if}
		{describeReviewState(state)}
		{#if openId}
			<a
				class={link}
				href={resolve('/portfolios/[slug]/reviews/[id]', { slug, id: String(openId) })}
			>
				Open review
			</a>
		{:else if wait?.kind === 'claude' || wait?.kind === 'loading'}
			<a class={link} href={resolve('/status')}>Open status</a>
		{/if}
	</p>
	{#if wait?.kind === 'retry'}
		<p class="text-xs text-muted-foreground">{wait.error}</p>
	{:else if failure}
		<p class="text-xs text-destructive">
			The last review failed: {failure.error}
			<a
				class="underline underline-offset-4"
				href={resolve('/portfolios/[slug]/reviews/[id]', { slug, id: String(failure.id) })}
			>
				Details
			</a>
		</p>
	{/if}
</div>
