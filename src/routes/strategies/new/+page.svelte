<script lang="ts">
	import { resolve } from '$app/paths';
	import StrategyForm from '#lib/components/strategy-form.svelte';

	let { data } = $props();
</script>

<svelte:head><title>New strategy · AI Portfolios</title></svelte:head>

<StrategyForm
	data={data.form}
	title="New strategy"
	submitLabel="Create strategy"
	cancelHref={resolve('/strategies')}
/>
