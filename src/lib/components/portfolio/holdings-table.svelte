<script lang="ts">
	import * as Table from '#lib/components/ui/table/index.js';
	import type { HeldPosition } from '#lib/server/services/portfolios.js';
	import HoldingRow from './holding-row.svelte';

	let { holdings, names }: { holdings: HeldPosition[]; names: Record<string, string> } = $props();

	const largestFirst = $derived(holdings.toSorted((a, b) => b.weight - a.weight));
</script>

<Table.Root>
	<Table.Header>
		<Table.Row class="hover:bg-transparent">
			<Table.Head class="pl-0">Position</Table.Head>
			<Table.Head class="text-right">Weight</Table.Head>
			<Table.Head class="hidden text-right lg:table-cell">Shares</Table.Head>
			<Table.Head class="hidden text-right lg:table-cell">Avg cost</Table.Head>
			<Table.Head class="hidden text-right lg:table-cell">Last close</Table.Head>
			<Table.Head class="hidden text-right sm:table-cell">Value</Table.Head>
			<Table.Head class="hidden text-right sm:table-cell">Profit</Table.Head>
			<Table.Head class="text-right max-sm:pr-0">Change</Table.Head>
			<Table.Head class="hidden text-right max-lg:pr-0 sm:table-cell">vs. S&amp;P 500</Table.Head>
			<Table.Head class="hidden pr-0 text-right lg:table-cell">Opened</Table.Head>
		</Table.Row>
	</Table.Header>
	<Table.Body>
		{#each largestFirst as holding (holding.ticker)}
			<HoldingRow {holding} name={names[holding.ticker]} />
		{/each}
	</Table.Body>
</Table.Root>
