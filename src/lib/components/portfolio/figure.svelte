<script lang="ts">
	import type { Snippet } from 'svelte';

	let { label, children, detail }: { label: string; children: Snippet; detail: Snippet } = $props();
</script>

<div class="flex flex-col gap-1 rounded-lg bg-card p-4">
	<dt class="text-xs text-muted-foreground">{label}</dt>
	<dd class="text-2xl font-medium sm:text-3xl">{@render children()}</dd>
	<dd class="text-xs text-muted-foreground">{@render detail()}</dd>
</div>
