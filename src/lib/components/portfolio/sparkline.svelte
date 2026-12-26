<script lang="ts">
	import { cn } from '#lib/utils.js';

	/** Growth of a portfolio, and of the S&P 500 in gray, over the same sessions. */
	let {
		portfolio,
		market,
		class: className
	}: { portfolio: number[]; market: number[] | null; class?: string } = $props();

	const all = $derived([...portfolio, ...(market ?? [])]);
	const low = $derived(Math.min(...all));
	const height = $derived(Math.max(...all) - low || 1);

	const points = (values: number[]) =>
		values
			.map((v, i) => {
				const x = (i / (values.length - 1)) * 100;
				return `${x.toFixed(2)},${(100 - ((v - low) / height) * 100).toFixed(2)}`;
			})
			.join(' ');
</script>

<svg
	viewBox="0 0 100 100"
	preserveAspectRatio="none"
	aria-hidden="true"
	fill="none"
	stroke-width="2"
	stroke-linejoin="round"
	stroke-linecap="round"
	class={cn('overflow-visible', className)}
>
	{#if market}
		<polyline
			points={points(market)}
			vector-effect="non-scaling-stroke"
			class="stroke-muted-foreground opacity-50"
		/>
	{/if}
	<polyline points={points(portfolio)} vector-effect="non-scaling-stroke" class="stroke-chart-1" />
</svg>
