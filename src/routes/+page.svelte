<script lang="ts">
	import { resolve } from '$app/paths';
	import Plus from '@lucide/svelte/icons/plus';
	import LiveRefresh from '#lib/components/live-refresh.svelte';
	import PortfolioCard from '#lib/components/portfolio/portfolio-card.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import { formatNumber } from '#lib/format.js';

	let { data } = $props();
	const progress = $derived(data.loading);
</script>

<svelte:head><title>Portfolios · AI Portfolios</title></svelte:head>

{#if data.portfolios.some((p) => p.state.kind === 'running' || p.state.kind === 'waiting')}
	<LiveRefresh seconds={15} />
{/if}

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-xl font-semibold">Portfolios</h1>
		{#if data.portfolios.length}
			<Button href={resolve('/portfolios/new')}><Plus />New portfolio</Button>
		{/if}
	</div>

	{#if !data.connected || progress || data.priceError}
		<p class="rounded-lg bg-warning-tag px-4 py-3 text-sm text-warning-tag-foreground">
			{#if progress}
				Reviews start when the market data has loaded: {formatNumber(progress.sessions)} of
				{formatNumber(progress.sessionsNeeded)} trading days and
				{formatNumber(progress.companies)} of {formatNumber(progress.companiesTracked)} companies so far.
			{:else if data.priceError}
				The closing prices could not be updated. {data.priceError}
			{:else}
				Claude is not connected, so no portfolio is reviewed.
			{/if}
			<a href={resolve('/status')} class="font-medium underline underline-offset-4">Open status</a>
		</p>
	{/if}

	{#if data.portfolios.length}
		<ul class="grid gap-3 md:grid-cols-2">
			{#each data.portfolios as portfolio (portfolio.slug)}
				<li><PortfolioCard {portfolio} /></li>
			{/each}
		</ul>
	{:else}
		<Empty.Root class="py-16">
			<Empty.Header>
				<Empty.Title>No portfolios yet</Empty.Title>
				<Empty.Description>
					Choose a strategy and an amount. Claude builds the portfolio and reviews it from then on.
				</Empty.Description>
			</Empty.Header>
			<Button href={resolve('/portfolios/new')}><Plus />New portfolio</Button>
		</Empty.Root>
	{/if}
</div>
