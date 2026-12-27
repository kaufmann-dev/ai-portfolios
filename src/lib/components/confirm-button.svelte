<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { buttonVariants } from '#lib/components/ui/button/index.js';

	/** A button for something that cannot be undone: it asks first, then submits a form action. */
	let {
		label,
		title,
		description,
		action,
		confirm,
		keep,
		fields = {}
	}: {
		label: string;
		title: string;
		description: string;
		action: string;
		confirm: string;
		keep: string;
		/** Hidden fields of the form. */
		fields?: Record<string, string>;
	} = $props();
</script>

<AlertDialog.Root>
	<AlertDialog.Trigger class={buttonVariants({ variant: 'destructive' })}>
		{label}
	</AlertDialog.Trigger>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{title}</AlertDialog.Title>
			<AlertDialog.Description>{description}</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{keep}</AlertDialog.Cancel>
			<form method="POST" {action} class="contents" {@attach fromAction(enhance)}>
				{#each Object.entries(fields) as [name, value] (name)}
					<input type="hidden" {name} {value} />
				{/each}
				<AlertDialog.Action type="submit" variant="destructive-final">{confirm}</AlertDialog.Action>
			</form>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
