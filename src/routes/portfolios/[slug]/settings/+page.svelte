<script lang="ts">
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import ConfirmButton from '#lib/components/confirm-button.svelte';
	import PortfolioForm from '#lib/components/portfolio-form.svelte';

	let { data } = $props();
	const { name, slug } = $derived(data.portfolio);
	const href = $derived(resolve('/portfolios/[slug]', { slug }));
</script>

<svelte:head><title>Settings of {name} · AI Portfolios</title></svelte:head>

<div class="flex flex-col gap-3">
	<BackLink {href}>{name}</BackLink>
	<PortfolioForm
		data={data.form}
		strategies={data.strategies}
		title="Settings"
		submitLabel="Save"
		cancelHref={href}
		existing
	/>
	<div class="mt-7 flex max-w-160 flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="text-sm text-muted-foreground">
				Starts over without positions, history, and reviews.
			</p>
			<ConfirmButton
				label="Reset portfolio"
				title="Reset {name}?"
				description="This permanently deletes every position, order, and review, and the performance history. The portfolio stays, and Claude builds it anew."
				action="?/reset"
				confirm="Reset"
				keep="Keep history"
			/>
		</div>
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="text-sm text-muted-foreground">Removes the portfolio with all its history.</p>
			<ConfirmButton
				label="Delete portfolio"
				title="Delete {name}?"
				description="This permanently deletes the portfolio, its reviews, and its performance history."
				action="?/delete"
				confirm="Delete"
				keep="Keep it"
			/>
		</div>
	</div>
</div>
