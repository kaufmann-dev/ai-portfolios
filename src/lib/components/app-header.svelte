<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { toggleMode } from 'mode-watcher';
	import CircleUser from '@lucide/svelte/icons/circle-user';
	import Plug from '@lucide/svelte/icons/plug';
	import LogOut from '@lucide/svelte/icons/log-out';
	import SunMoon from '@lucide/svelte/icons/sun-moon';
	import { authClient } from '#lib/auth-client.js';
	import Logo from '#lib/components/logo.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';

	let { user }: { user: { email: string } } = $props();

	const links = [
		{ route: '/', label: 'Portfolios' },
		{ route: '/strategies', label: 'Strategies' },
		{ route: '/status', label: 'Status' }
	] as const;

	function isCurrent(route: string): boolean {
		const path = page.url.pathname;
		return route === '/' ? path === '/' || path.startsWith('/portfolios') : path.startsWith(route);
	}

	async function signOut() {
		// Ends the local session, then Pocket ID's session (RP-initiated logout) when available.
		const { data } = await authClient.signOut({ callbackURL: '/login', disableRedirect: true });
		window.location.assign(data?.url ?? '/login');
	}
</script>

<header class="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3 sm:gap-4 sm:px-8">
	<a href={resolve('/')} class="flex items-center gap-2 rounded-sm font-semibold">
		<Logo class="size-6" />
		<span class="sr-only sm:not-sr-only">AI Portfolios</span>
	</a>
	<nav class="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" aria-label="Main">
		{#each links as link (link.route)}
			<Button
				href={resolve(link.route)}
				variant="ghost"
				class="px-2 -outline-offset-2 aria-[current=page]:bg-muted aria-[current=page]:font-semibold aria-[current=page]:text-foreground sm:px-3"
				aria-current={isCurrent(link.route) ? 'page' : undefined}
			>
				{link.label}
			</Button>
		{/each}
	</nav>
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="icon" aria-label="Account">
					<CircleUser />
				</Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end" class="w-max max-w-[calc(100vw-2rem)]">
			<DropdownMenu.Label class="truncate font-normal text-muted-foreground">
				{user.email}
			</DropdownMenu.Label>
			<DropdownMenu.Separator />
			<DropdownMenu.Item>
				{#snippet child({ props })}
					<a {...props} href={resolve('/connections')}>
						<Plug />
						Connected apps
					</a>
				{/snippet}
			</DropdownMenu.Item>
			<DropdownMenu.Item onSelect={toggleMode}>
				<SunMoon />
				Toggle theme
			</DropdownMenu.Item>
			<DropdownMenu.Item onSelect={signOut}>
				<LogOut />
				Sign out
			</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
</header>
