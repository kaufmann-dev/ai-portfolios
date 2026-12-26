<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { superForm, type Infer, type SuperValidated } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import type { ResolvedPathname } from '$app/types';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Form from '#lib/components/ui/form/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { strategySchema } from '#lib/schemas.js';

	let {
		data,
		title,
		action,
		submitLabel,
		cancelHref
	}: {
		data: SuperValidated<Infer<typeof strategySchema>>;
		title: string;
		action?: string;
		submitLabel: string;
		cancelHref: ResolvedPathname;
	} = $props();

	// svelte-ignore state_referenced_locally
	const form = superForm(data, { validators: zod4Client(strategySchema), resetForm: false });
	const { form: formData, enhance, submitting, message } = form;

	const cadences = {
		daily: { label: 'Daily', text: 'Claude reviews its portfolios after every close.' },
		weekly: {
			label: 'Weekly',
			text: 'Claude reviews its portfolios after the last close of a week.'
		},
		monthly: {
			label: 'Monthly',
			text: 'Claude reviews its portfolios after the last close of a month.'
		}
	};
</script>

<form
	method="POST"
	{action}
	{@attach fromAction(enhance)}
	class="flex max-w-160 flex-col gap-6 rounded-xl bg-card p-6"
>
	<h1 class="text-lg font-semibold">{title}</h1>
	<div class="grid gap-6 sm:grid-cols-[1fr_10rem]">
		<Form.Field {form} name="name">
			<Form.Control>
				{#snippet children({ props })}
					<Form.Label>Name</Form.Label>
					<Input {...props} bind:value={$formData.name} autocomplete="off" />
				{/snippet}
			</Form.Control>
			<Form.FieldErrors />
		</Form.Field>
		<Form.Field {form} name="cadence">
			<Form.Control>
				{#snippet children({ props })}
					<Form.Label>Reviews</Form.Label>
					<NativeSelect.Root {...props} bind:value={$formData.cadence} class="w-full">
						{#each Object.entries(cadences) as [value, { label }] (value)}
							<NativeSelect.Option {value}>{label}</NativeSelect.Option>
						{/each}
					</NativeSelect.Root>
				{/snippet}
			</Form.Control>
			<Form.FieldErrors />
		</Form.Field>
	</div>
	<Form.Field {form} name="content">
		<Form.Control>
			{#snippet children({ props })}
				<Form.Label>Strategy</Form.Label>
				<Textarea
					{...props}
					bind:value={$formData.content}
					class="min-h-80 font-mono"
					placeholder="What to buy, how to size positions, when to sell, and which risks to avoid"
				/>
			{/snippet}
		</Form.Control>
		<Form.Description>
			Claude receives this text as it is. {cadences[$formData.cadence].text}
		</Form.Description>
		<Form.FieldErrors />
	</Form.Field>
	<div class="flex flex-wrap items-center justify-end gap-2">
		{#if $message}
			<p role="status" class="mr-auto text-sm text-muted-foreground">{$message}</p>
		{/if}
		<Button href={cancelHref} variant="secondary">Cancel</Button>
		<Form.Button disabled={$submitting}>{submitLabel}</Form.Button>
	</div>
</form>
