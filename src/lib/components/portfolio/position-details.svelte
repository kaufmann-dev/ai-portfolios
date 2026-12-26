<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Table from '#lib/components/ui/table/index.js';

	/** The row below a position with its reasoning. `children` are the figures that only fit into the table on wide screens. */
	let {
		id,
		colspan,
		thesis,
		exit,
		children
	}: { id: string; colspan: number; thesis: string; exit: string; children: Snippet } = $props();
</script>

<Table.Row {id} class="hover:bg-transparent">
	<Table.Cell {colspan} class="py-3 pr-2 pl-7.5 whitespace-normal">
		<dl class="grid max-w-[75ch] gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr] sm:gap-y-2">
			<dt class="text-muted-foreground max-sm:text-xs">Thesis</dt>
			<dd class="wrap-anywhere whitespace-pre-wrap max-sm:mb-2">{thesis}</dd>
			<dt class="text-muted-foreground max-sm:text-xs">Exit plan</dt>
			<dd class="wrap-anywhere whitespace-pre-wrap max-sm:mb-2">{exit}</dd>
		</dl>
		<p class="text-xs text-muted-foreground lg:hidden">{@render children()}</p>
	</Table.Cell>
</Table.Row>
