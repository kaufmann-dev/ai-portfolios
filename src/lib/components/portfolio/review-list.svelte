<script lang="ts">
	import { resolve } from '$app/paths';
	import { Badge, type BadgeVariant } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { formatDateTime } from '#lib/format.js';

	export interface ReviewEntry {
		id: number;
		at: Date;
		text: string;
		badge: { label: string; variant: BadgeVariant } | null;
	}

	let { slug, reviews }: { slug: string; reviews: ReviewEntry[] } = $props();

	const FIRST = 10;
	let all = $state(false);
	const shown = $derived(all ? reviews : reviews.slice(0, FIRST));
</script>

<ul class="-mx-3 flex flex-col">
	{#each shown as review (review.id)}
		<li class="relative flex items-center gap-3 rounded-md px-3 py-2 hover:bg-muted">
			<div class="min-w-0 flex-1">
				<a
					href={resolve('/portfolios/[slug]/reviews/[id]', { slug, id: String(review.id) })}
					class="stretched-link text-sm font-medium"
				>
					{formatDateTime(review.at)}
				</a>
				<p class="truncate text-xs text-muted-foreground">{review.text}</p>
			</div>
			{#if review.badge}
				<Badge variant={review.badge.variant}>{review.badge.label}</Badge>
			{/if}
		</li>
	{/each}
</ul>
{#if shown.length < reviews.length}
	<Button variant="secondary" size="sm" class="w-fit" onclick={() => (all = true)}>
		Show all {reviews.length}
	</Button>
{/if}
