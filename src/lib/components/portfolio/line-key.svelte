<script lang="ts">
	/** The stroke beside a name that tells which line of a chart it belongs to. */
	let { of }: { of: 'portfolio' | 'market' } = $props();
</script>

<span
	aria-hidden="true"
	class={[
		'inline-block h-0.5 w-3 shrink-0 rounded-full align-middle',
		of === 'portfolio' ? 'bg-chart-1' : 'bg-muted-foreground'
	]}
></span>
