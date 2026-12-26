<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import type { ClosedPositionView } from '#lib/server/services/portfolios.js';
	import ClosedRow from './closed-row.svelte';

	let { closed, names }: { closed: ClosedPositionView[]; names: Record<string, string> } = $props();

	const FIRST = 10;
	let all = $state(false);
	const shown = $derived(all ? closed : closed.slice(0, FIRST));
</script>

<Table.Root>
	<Table.Header>
		<Table.Row class="hover:bg-transparent">
			<Table.Head class="pl-0">Position</Table.Head>
			<Table.Head class="hidden text-right lg:table-cell">Opened</Table.Head>
			<Table.Head class="text-right">Closed</Table.Head>
			<Table.Head class="hidden text-right lg:table-cell">Avg cost</Table.Head>
			<Table.Head class="hidden text-right lg:table-cell">Exit price</Table.Head>
			<Table.Head class="hidden text-right sm:table-cell">Profit</Table.Head>
			<Table.Head class="text-right max-sm:pr-0">Change</Table.Head>
			<Table.Head class="hidden pr-0 text-right sm:table-cell">vs. S&amp;P 500</Table.Head>
		</Table.Row>
	</Table.Header>
	<Table.Body>
		{#each shown as position (`${position.ticker}-${position.side}-${position.closedOn}`)}
			<ClosedRow {position} name={names[position.ticker]} />
		{/each}
	</Table.Body>
</Table.Root>
{#if shown.length < closed.length}
	<Button variant="secondary" size="sm" class="w-fit" onclick={() => (all = true)}>
		Show all {closed.length}
	</Button>
{/if}
