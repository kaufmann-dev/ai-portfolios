<script lang="ts">
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import ConfirmButton from '#lib/components/confirm-button.svelte';
	import StrategyForm from '#lib/components/strategy-form.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { formatDateTime } from '#lib/format.js';

	let { data } = $props();
	const { strategy } = $derived(data);
	const row =
		'relative flex items-center justify-between gap-3 rounded-md px-3 py-2 hover:bg-muted';
</script>

<svelte:head><title>{strategy.name} · AI Portfolios</title></svelte:head>

<div class="flex flex-col gap-3">
	<BackLink href={resolve('/strategies')}>Strategies</BackLink>
	<div class="grid items-start gap-10 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] lg:gap-8">
		{#key strategy.id}
			<StrategyForm
				data={data.form}
				title={strategy.name}
				action="?/save"
				submitLabel="Save"
				cancelHref={resolve('/strategies')}
			/>
		{/key}

		<div class="flex flex-col gap-10">
			<section class="flex flex-col gap-3" aria-labelledby="portfolios">
				<h2 id="portfolios" class="text-base font-semibold">Portfolios</h2>
				{#if data.portfolios.length}
					<ul class="-mx-3 flex flex-col">
						{#each data.portfolios as portfolio (portfolio.slug)}
							<li class={row}>
								<a
									href={resolve('/portfolios/[slug]', { slug: portfolio.slug })}
									class="stretched-link truncate text-sm font-medium"
								>
									{portfolio.name}
								</a>
							</li>
						{/each}
					</ul>
				{/if}
				<Button
					href={resolve(`/portfolios/new?strategy=${strategy.slug}`)}
					variant="soft"
					class="w-fit"
				>
					New portfolio
				</Button>
			</section>

			<section class="flex flex-col gap-3" aria-labelledby="versions">
				<h2 id="versions" class="text-base font-semibold">Versions</h2>
				<ul class="-mx-3 flex flex-col">
					{#each data.versions as v (v.version)}
						<li class={row}>
							<div>
								<a
									href={resolve('/strategies/[slug]/versions/[version]', {
										slug: strategy.slug,
										version: String(v.version)
									})}
									class="stretched-link text-sm font-medium"
								>
									v{v.version}
								</a>
								<p class="text-xs text-muted-foreground">{formatDateTime(v.createdAt)}</p>
							</div>
							{#if v.version === strategy.version}<Badge variant="secondary">Current</Badge>{/if}
						</li>
					{/each}
				</ul>
			</section>

			{#if !data.portfolios.length}
				<ConfirmButton
					label="Delete strategy"
					title="Delete {strategy.name}?"
					description="This permanently deletes the strategy with all its versions. Reviews that followed it stay."
					action="?/delete"
					confirm="Delete"
					keep="Keep it"
				/>
			{/if}
		</div>
	</div>
</div>
