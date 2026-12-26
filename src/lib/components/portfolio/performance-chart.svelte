<script lang="ts">
	import { scaleUtc } from 'd3-scale';
	import { LineChart } from 'layerchart';
	import * as Chart from '#lib/components/ui/chart/index.js';
	import { formatDate, formatSignedPct } from '#lib/format.js';
	import LineKey from './line-key.svelte';

	/** Growth of 1 at each close, for the portfolio and for the S&P 500. */
	let { series, market }: { series: { date: string; index: number }[]; market: number[] | null } =
		$props();

	const data = $derived(
		series.map((p, i) => ({
			date: new Date(`${p.date}T00:00:00Z`),
			portfolio: p.index - 1,
			market: market ? market[i] - 1 : null
		}))
	);
	const config = {
		market: { label: 'S&P 500', color: 'var(--muted-foreground)' },
		portfolio: { label: 'Portfolio', color: 'var(--chart-1)' }
	} satisfies Chart.ChartConfig;
	const lines = $derived(
		(['market', 'portfolio'] as const)
			.filter((key) => key === 'portfolio' || market)
			.map((key) => ({ key, ...config[key] }))
	);
	/** About how many steps the return axis has; the axis and the grid lines have to agree. */
	const Y_TICKS = 5;
	const axisDate = (d: Date) =>
		d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
</script>

{#if data.length < 2}
	<p class="text-sm text-muted-foreground">
		The chart appears after the portfolio has been valued at two closes.
	</p>
{:else}
	<div class="flex flex-col gap-3 rounded-lg bg-card p-4">
		<ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
			<li><LineKey of="portfolio" /> Portfolio</li>
			{#if market}<li><LineKey of="market" /> S&amp;P 500</li>{/if}
		</ul>
		<Chart.Container
			{config}
			class="aspect-auto h-64 w-full [&_.lc-highlight-line]:stroke-border [&_.lc-highlight-line]:stroke-1"
			role="img"
			aria-label="Total return of the portfolio and the S&P 500 from {formatDate(
				series[0].date
			)} to {formatDate(series.at(-1)!.date)}"
		>
			<LineChart
				{data}
				x="date"
				xScale={scaleUtc()}
				padding={{ left: 48, bottom: 28, top: 8, right: 8 }}
				series={lines}
				props={{
					spline: { strokeWidth: 2 },
					// One tick per session for short histories; otherwise let the scale choose.
					xAxis: {
						format: axisDate,
						ticks: data.length <= 6 ? data.map((d) => d.date) : 5,
						tickLength: 10
					},
					yAxis: {
						format: (v: number) => `${Number((v * 100).toFixed(1))}%`.replace('-', '−'),
						ticks: Y_TICKS
					},
					grid: { yTicks: Y_TICKS }
				}}
			>
				{#snippet tooltip()}
					<Chart.Tooltip
						labelFormatter={(d) => formatDate((d as Date).toISOString().slice(0, 10))}
						indicator="line"
					>
						{#snippet formatter({ value, item })}
							<span class="flex w-full items-center gap-2">
								<LineKey of={item.key === 'portfolio' ? 'portfolio' : 'market'} />
								<span class="font-medium tabular-nums">{formatSignedPct(Number(value))}</span>
								<span class="text-muted-foreground">{item.label}</span>
							</span>
						{/snippet}
					</Chart.Tooltip>
				{/snippet}
			</LineChart>
		</Chart.Container>
	</div>
{/if}
