<script lang="ts">
	import type { LayoutData } from './$types';
	import { page } from '$app/stores';
	import {
		LayoutDashboard, Package, Pill, FileText, Users, Stethoscope, Coins,
		Settings, LogOut, Menu, X, Bell, CreditCard, Images, BarChart3
	} from 'lucide-svelte';

	let { data, children }: {  data: LayoutData; children: import("svelte").Snippet  } = $props();
	let sidebarOpen = $state(false);

	const navItems = [
		{ href: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
		{ href: '/admin/orders', icon: Package, label: 'Orders' },
		{ href: '/admin/medicines', icon: Pill, label: 'Medicines' },
		{ href: '/admin/prescriptions', icon: FileText, label: 'Slip Review' },
		{ href: '/admin/users', icon: Users, label: 'Users' },
		{ href: '/admin/payments', icon: CreditCard, label: 'Payments' },
		{ href: '/admin/content', icon: Images, label: 'Content library' },
		{ href: '/admin/reports', icon: BarChart3, label: 'Reports' },
		{ href: '/admin/doctors', icon: Stethoscope, label: 'Doctors' },
		{ href: '/admin/rewards', icon: Coins, label: 'Rewards' },
		{ href: '/admin/settings', icon: Settings, label: 'Settings' }
	];
</script>

<div class="min-h-screen bg-gray-50 flex">
	<!-- Desktop Sidebar -->
	<aside class="hidden md:flex flex-col w-60 bg-white border-r border-gray-100 py-5 px-3 fixed h-full z-20">
		<div class="px-3 mb-8">
			<div class="font-bold text-purple-700 text-lg leading-none">E-Medical</div>
			<div class="text-xs text-gray-400">Admin Dashboard</div>
		</div>
		<nav class="flex-1 space-y-0.5 overflow-y-auto">
			{#each navItems as item}
				<a href={item.href} aria-current={$page.url.pathname === item.href || $page.url.pathname.startsWith(`${item.href}/`) ? 'page' : undefined} class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors {$page.url.pathname === item.href || $page.url.pathname.startsWith(`${item.href}/`) ? 'bg-purple-50 text-purple-700' : 'text-gray-600 hover:bg-purple-50 hover:text-purple-700'}">
					<item.icon size={18} />
					{item.label}
				</a>
			{/each}
		</nav>
		<div class="mt-auto pt-4 border-t border-gray-100">
			<div class="px-3 py-2 text-xs text-gray-400 truncate">{data.user?.fullName}</div>
			<div class="px-3 py-1 text-xs font-medium text-purple-600 capitalize">{data.user?.role?.replace('_', ' ')}</div>
			<a href="/auth/logout" class="mt-2 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 transition-colors">
				<LogOut size={18} /> Logout
			</a>
		</div>
	</aside>

	<!-- Mobile header -->
	<div class="md:hidden fixed top-0 left-0 right-0 z-40 h-16 bg-white border-b border-gray-100 px-4 py-2 flex items-center justify-between">
		<a href="/admin/dashboard" class="font-bold text-purple-700">E-Medical · Admin</a>
		<div class="flex items-center gap-3">
			<a href="/admin/notifications" aria-label="Notifications" class="relative inline-flex min-h-10 min-w-10 items-center justify-center p-2 text-gray-500"><Bell size={20} />{#if data.unreadNotifications > 0}<span class="absolute -right-1 -top-1 h-4 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] leading-4 text-white">{data.unreadNotifications > 9 ? '9+' : data.unreadNotifications}</span>{/if}</a>
			<button aria-label={sidebarOpen ? 'Close menu' : 'Open menu'} aria-expanded={sidebarOpen} onclick={() => sidebarOpen = !sidebarOpen} class="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg p-2.5 text-gray-600 hover:bg-gray-100">
				{#if sidebarOpen}<X size={22} />{:else}<Menu size={22} />{/if}
			</button>
		</div>
	</div>

	<!-- Mobile sidebar -->
	{#if sidebarOpen}
		<button type="button" aria-label="Close navigation menu" class="md:hidden fixed inset-0 z-30 cursor-default border-0 bg-black/40" onclick={() => sidebarOpen = false}></button>
		<aside class="md:hidden fixed left-0 top-0 h-full w-72 max-w-[85vw] bg-white z-40 py-5 px-3 flex flex-col shadow-xl">
			<div class="px-3 mb-6">
				<div class="font-bold text-purple-700 text-lg">E-Medical Admin</div>
			</div>
			<nav class="flex-1 space-y-0.5 overflow-y-auto">
				{#each navItems as item}
					<a href={item.href} onclick={() => sidebarOpen = false} class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:bg-purple-50 hover:text-purple-700 transition-colors">
						<item.icon size={18} /> {item.label}
					</a>
				{/each}
			</nav>
			<a href="/auth/logout" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50">
				<LogOut size={18} /> Logout
			</a>
		</aside>
	{/if}

	<!-- Main content -->
	<div class="flex-1 md:ml-60 pt-0 md:pt-0">
		<div class="hidden md:flex items-center justify-between bg-white border-b border-gray-100 px-6 py-3 sticky top-0 z-10">
			<div class="text-sm text-gray-500">Welcome back, <span class="font-semibold text-gray-800">{data.user?.fullName}</span></div>
			<a href="/admin/notifications" aria-label="Notifications" class="relative inline-flex min-h-10 min-w-10 items-center justify-center p-2.5 text-gray-400 hover:text-purple-600">
				<Bell size={20} />
				{#if data.unreadNotifications > 0}<span class="absolute -right-1 -top-1 min-w-5 h-5 rounded-full bg-red-500 px-1 text-center text-xs leading-5 text-white">{data.unreadNotifications > 99 ? '99+' : data.unreadNotifications}</span>{/if}
			</a>
		</div>
		<div class="pt-16 pb-20 md:pt-0 md:pb-0">
			{@render children()}
		</div>
		<!-- Mobile bottom navigation -->
		<nav aria-label="Admin quick navigation" class="md:hidden fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-gray-200 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.08)] backdrop-blur">
			<a href="/admin/dashboard" aria-current={$page.url.pathname === '/admin/dashboard' ? 'page' : undefined} class="flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium {$page.url.pathname === '/admin/dashboard' ? 'text-purple-700' : 'text-gray-500'}">
				<LayoutDashboard size={19} />
				<span class="truncate max-w-full">Home</span>
			</a>
			<a href="/admin/orders" aria-current={$page.url.pathname === '/admin/orders' || $page.url.pathname.startsWith('/admin/orders/') ? 'page' : undefined} class="flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium {$page.url.pathname === '/admin/orders' || $page.url.pathname.startsWith('/admin/orders/') ? 'text-purple-700' : 'text-gray-500'}">
				<Package size={19} />
				<span class="truncate max-w-full">Orders</span>
			</a>
			<a href="/admin/prescriptions" aria-current={$page.url.pathname === '/admin/prescriptions' || $page.url.pathname.startsWith('/admin/prescriptions/') ? 'page' : undefined} class="flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium {$page.url.pathname === '/admin/prescriptions' || $page.url.pathname.startsWith('/admin/prescriptions/') ? 'text-purple-700' : 'text-gray-500'}">
				<FileText size={19} />
				<span class="truncate max-w-full">Slips</span>
			</a>
			<button type="button" aria-label="Open navigation menu" onclick={() => sidebarOpen = true} class="flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium text-gray-500">
				<Menu size={19} />
				<span class="truncate max-w-full">Menu</span>
			</button>
		</nav>
	</div>
</div>
