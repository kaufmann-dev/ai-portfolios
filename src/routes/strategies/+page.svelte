<script lang="ts">
	import { resolve } from '$app/paths';
	import Plus from '@lucide/svelte/icons/plus';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import { formatDateTime } from '#lib/format.js';

	let { data } = $props();
</script>

<svelte:head><title>Strategies · AI Portfolios</title></svelte:head>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-xl font-semibold">Strategies</h1>
		{#if data.strategies.length}
			<Button href={resolve('/strategies/new')}><Plus />New strategy</Button>
		{/if}
	</div>

	{#if data.strategies.length}
		<ul class="grid gap-3 md:grid-cols-2">
			{#each data.strategies as strategy (strategy.slug)}
				<li class="relative flex flex-col gap-1 rounded-lg bg-card p-4 hover:tint-muted">
					<h2 class="truncate text-sm font-medium">
						<a href={resolve('/strategies/[slug]', { slug: strategy.slug })} class="stretched-link">
							{strategy.name}
						</a>
					</h2>
					<p class="truncate text-xs text-muted-foreground">
						Reviewed {strategy.cadence} · {strategy.portfolios.join(', ') || 'No portfolio yet'}
					</p>
					<p class="truncate text-xs text-muted-foreground">
						v{strategy.version}, saved {formatDateTime(strategy.versionCreatedAt)}
					</p>
				</li>
			{/each}
		</ul>
	{:else}
		<Empty.Root class="py-16">
			<Empty.Header>
				<Empty.Title>No strategies yet</Empty.Title>
				<Empty.Description>
					A strategy is the text Claude follows when it manages a portfolio.
				</Empty.Description>
			</Empty.Header>
			<Button href={resolve('/strategies/new')}><Plus />New strategy</Button>
		</Empty.Root>
	{/if}
</div>
