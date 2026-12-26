<script lang="ts">
	import SignedValue from '#lib/components/signed-value.svelte';
	import { formatDate, formatDay, formatPct } from '#lib/format.js';
	import type { Benchmark } from '#lib/server/services/portfolios.js';
	import type { Metrics } from '#lib/server/portfolio/valuation.js';
	import Figure from './figure.svelte';

	let {
		metrics,
		benchmark,
		since
	}: { metrics: Metrics; benchmark: Benchmark | null; since: string } = $props();
</script>

{#snippet market(value: number | undefined)}
	{#if value !== undefined}S&amp;P 500 <SignedValue {value} />{/if}
{/snippet}

<dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
	<Figure label="Total return">
		<SignedValue value={metrics.totalReturn} />
		{#snippet detail()}{@render market(benchmark?.totalReturn)}{/snippet}
	</Figure>
	<Figure label={metrics.asOf ? formatDay(metrics.asOf) : 'Last day'}>
		<SignedValue value={metrics.lastDayReturn} />
		{#snippet detail()}{@render market(benchmark?.lastDayReturn)}{/snippet}
	</Figure>
	<Figure label="Profit">
		<SignedValue value={metrics.cumPnl} kind="dollars" />
		{#snippet detail()}since {formatDate(since)}{/snippet}
	</Figure>
	<Figure label="Largest fall from a high">
		<span class="tabular-nums">{formatPct(metrics.maxDrawdown)}</span>
		{#snippet detail()}
			{#if metrics.annualizedVolatility !== null}
				Volatility {formatPct(metrics.annualizedVolatility)}
			{/if}
			{#if metrics.sharpe !== null}
				· Sharpe {metrics.sharpe.toFixed(2).replace('-', '−')}
			{/if}
		{/snippet}
	</Figure>
</dl>
