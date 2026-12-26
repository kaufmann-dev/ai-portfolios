<script lang="ts">
	import { resolve } from '$app/paths';
	import PortfolioForm from '#lib/components/portfolio-form.svelte';

	let { data } = $props();
</script>

<svelte:head><title>New portfolio · AI Portfolios</title></svelte:head>

<PortfolioForm
	data={data.form}
	strategies={data.strategies}
	title="New portfolio"
	submitLabel="Create portfolio"
	cancelHref={resolve('/')}
/>
