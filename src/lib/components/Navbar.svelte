<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { Activity, Bell, ChevronDown, CircleUserRound, FileText, LogOut, MapPin, Menu, Microscope, Package, Pill, ShoppingCart, User, Wallet, X } from 'lucide-svelte';

	let { user }: { user: App.Locals['user'] } = $props();
	const dashboardPaths: Record<string, string> = {
		SUPER_ADMIN: '/admin/dashboard',
		PHARMACY_ADMIN: '/admin/dashboard',
		PHARMACIST: '/admin/dashboard',
		DOCTOR: '/doctor/dashboard',
		DELIVERY: '/',
		CUSTOMER: '/customer/dashboard'
	};
	let dashboardHref = $derived(user ? dashboardPaths[user.role] ?? '/customer/dashboard' : '/auth/login');
	let isPharmacyStaff = $derived(!!user && ['SUPER_ADMIN', 'PHARMACY_ADMIN', 'PHARMACIST'].includes(user.role));
	let isCustomer = $derived(user?.role === 'CUSTOMER');
	let notificationsHref = $derived(isPharmacyStaff ? '/admin/notifications' : dashboardHref);
	let notificationsLabel = $derived(isPharmacyStaff ? 'Notifications' : 'Go to your dashboard');
	let mobileMenuOpen = $state(false);
	let accountMenuOpen = $state(false);
	let cartCount = $state(0);
	const navLinks = $derived([
		{ href: '/shop', label: 'Medicines' },
		{ href: '/shop?category=vitamins', label: 'Vitamins & wellness' },
		{ href: '/shop?category=skincare', label: 'Personal care' },
		{ href: '/customer/prescriptions', label: user ? 'My Slips' : 'Upload Slip' }
	]);
	const accountLinks = $derived(
		isCustomer
			? [
				{ href: '/customer/dashboard', label: 'My Account', icon: User },
				{ href: '/customer/addresses', label: 'My Addresses', icon: MapPin },
				{ href: '/customer/orders', label: 'Purchase History', icon: Package },
				{ href: '/customer/prescriptions', label: 'My Slips', icon: FileText },
				{ href: '/customer/wallet', label: 'My Wallet', icon: Wallet }
			]
			: [{ href: dashboardHref, label: 'Dashboard', icon: User }]
	);

	function closeMenus() {
		mobileMenuOpen = false;
		accountMenuOpen = false;
	}

	onMount(() => {
		const updateCount = () => {
			try { cartCount = Object.values(JSON.parse(localStorage.getItem('emedCart') || '{}')).reduce((sum: number, item: any) => sum + (item.qty || 0), 0); } catch { cartCount = 0; }
		};
		const onDocClick = (e: MouseEvent) => {
			const target = e.target as HTMLElement | null;
			if (!target?.closest('.account-menu-wrap')) accountMenuOpen = false;
		};
		const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMenus(); };
		updateCount();
		window.addEventListener('cart-updated', updateCount);
		document.addEventListener('click', onDocClick);
		document.addEventListener('keydown', onKey);
		return () => {
			window.removeEventListener('cart-updated', updateCount);
			document.removeEventListener('click', onDocClick);
			document.removeEventListener('keydown', onKey);
		};
	});
</script>

<header class="site-header">
	<div class="header-inner">
		<a href="/" class="brand" aria-label="E-Medical Sehore home">
			<span class="brand-mark"><span class="brand-cross">+</span></span>
			<span class="brand-type"><strong>E-Medical</strong><small>SEHORE PHARMACY</small></span>
		</a>
		<a href="/shop" class="delivery-location" aria-label="Browse medicines — delivery available in Sehore, Madhya Pradesh"><span class="location-pin"><Activity size={16} /></span><span><small>DELIVERING TO</small><strong>Sehore, Madhya Pradesh</strong></span></a>
		<div class="desktop-links">{#each navLinks as link}<a href={link.href} class:current={$page.url.pathname === link.href}>{link.label}</a>{/each}</div>
		<div class="header-actions">
			{#if user}<a href={notificationsHref} class="icon-action" aria-label={notificationsLabel} title={notificationsLabel}><Bell size={19} /></a>{/if}
			<a href="/cart" class="icon-action cart-action" aria-label="Shopping cart"><ShoppingCart size={20} />{#if cartCount > 0}<span class="cart-count">{cartCount > 99 ? '99+' : cartCount}</span>{/if}</a>
			{#if user}
				<div class="account-menu-wrap">
					<button type="button" class="account-link account-trigger" aria-haspopup="menu" aria-expanded={accountMenuOpen} onclick={() => (accountMenuOpen = !accountMenuOpen)}>
						<User size={16} />
						<span>{user.fullName.split(' ')[0]}</span>
						<ChevronDown size={14} class="account-chevron {accountMenuOpen ? 'open' : ''}" />
					</button>
					{#if accountMenuOpen}
						<div class="account-dropdown" role="menu" aria-label="Account menu">
							<div class="account-dropdown-head">
								<strong>{user.fullName}</strong>
								<span>{user.email}</span>
							</div>
							{#each accountLinks as link}
								<a href={link.href} role="menuitem" class="account-dropdown-item" onclick={closeMenus}>
									<link.icon size={16} />
									<span>{link.label}</span>
								</a>
							{/each}
							<div class="account-dropdown-divider"></div>
							<a href="/auth/logout" role="menuitem" class="account-dropdown-item logout" onclick={closeMenus}>
								<LogOut size={16} />
								<span>Logout</span>
							</a>
						</div>
					{/if}
				</div>
			{:else}
				<a href="/auth/login" class="login-link">Sign in</a><a href="/auth/register" class="account-link signup-link"><span>Create account</span></a>
			{/if}
			<button class="menu-toggle" aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} onclick={() => mobileMenuOpen = !mobileMenuOpen}>{#if mobileMenuOpen}<X size={21} />{:else}<Menu size={21} />{/if}</button>
		</div>
	</div>
	{#if mobileMenuOpen}<nav class="mobile-menu">{#each navLinks as link}<a href={link.href} onclick={() => mobileMenuOpen = false}>{link.label}<span>›</span></a>{/each}<a href="/cart" onclick={() => mobileMenuOpen = false}>Your cart<span>›</span></a></nav>{/if}
</header>

<nav class="mobile-bottom-nav" aria-label="Primary navigation">
	<button type="button" onclick={() => mobileMenuOpen = !mobileMenuOpen}><Menu size={20} strokeWidth={1.8} /><span>Menu</span></button>
	<a href="/shop" class:active={$page.url.pathname.startsWith('/shop')}><Pill size={20} strokeWidth={1.8} /><span>Pharmacy</span></a>
	<a href="/shop?category=devices" class:active={$page.url.searchParams.get('category') === 'devices'}><Microscope size={20} strokeWidth={1.8} /><span>Diagnostics</span></a>
	<a href={dashboardHref} class:active={$page.url.pathname.includes('dashboard') || $page.url.pathname.includes('login')}><CircleUserRound size={20} strokeWidth={1.8} /><span>Account</span></a>
</nav>

<style>
	.site-header{position:sticky;top:0;z-index:40;background:var(--color-surface);border-bottom:1px solid var(--color-line)}.header-inner{height:69px;max-width:1230px;margin:auto;padding:0 25px;display:flex;align-items:center;gap:28px}.brand{display:flex;align-items:center;gap:9px;text-decoration:none;color:var(--color-ink);flex:none}.brand-mark{width:35px;height:35px;border-radius:11px;background:var(--color-brand-deep);display:grid;place-items:center;box-shadow:0 4px 10px color-mix(in srgb,var(--color-brand-deep) 25%,transparent)}.brand-cross{font-size:30px;line-height:1;color:var(--color-brand-ink);font-weight:450;margin-top:-3px}.brand-type strong,.brand-type small{display:block}.brand-type strong{font-size:14px;letter-spacing:-.03em}.brand-type small{font-size:7px;letter-spacing:.13em;color:var(--color-ink-faint);margin-top:2px}.delivery-location{display:flex;align-items:center;gap:8px;text-decoration:none;color:var(--color-ink);flex:none}.location-pin{width:30px;height:30px;border-radius:9px;background:var(--color-purple-100);display:grid;place-items:center;color:var(--color-brand)}.delivery-location small,.delivery-location strong{display:block}.delivery-location small{font-size:7px;letter-spacing:.12em;color:var(--color-ink-faint)}.delivery-location strong{font-size:10px;font-weight:650;margin-top:2px}.desktop-links{display:flex;align-items:center;justify-content:center;gap:22px;flex:1}.desktop-links a{font-size:13px;color:var(--color-ink-soft);text-decoration:none;white-space:nowrap;padding:8px 0}.desktop-links a:hover,.desktop-links a.current{color:var(--color-brand)}.header-actions{display:flex;align-items:center;gap:14px;flex:none}.icon-action{width:44px;height:44px;color:var(--color-ink-soft);display:grid;place-items:center;text-decoration:none;position:relative}.cart-count{position:absolute;right:-2px;top:-1px;min-width:16px;height:16px;padding:0 4px;border-radius:10px;background:var(--color-danger);color:var(--color-brand-ink);font-size:9px;font-weight:700;display:grid;place-items:center;border:1.5px solid var(--color-surface)}.login-link{font-size:10px;text-decoration:none;color:var(--color-ink-soft);white-space:nowrap}.account-link{height:34px;padding:0 11px;border-radius:8px;background:var(--color-purple-100);color:var(--color-brand-bright);text-decoration:none;display:flex;align-items:center;gap:6px;font-size:10px;font-weight:650;white-space:nowrap}.signup-link{background:var(--color-brand-deep);color:var(--color-brand-ink)}.menu-toggle{display:none;border:0;background:none;color:var(--color-ink-soft);min-width:44px;min-height:44px;place-items:center;padding:0}.mobile-menu{display:none}.mobile-bottom-nav{display:none}
	@media(max-width:980px){.header-inner{gap:16px;padding:0 18px}.desktop-links{gap:14px}.desktop-links a{font-size:9px}.header-actions{gap:8px}}
	@media(max-width:760px){.header-inner{height:59px;padding:0 16px;gap:11px}.brand{display:none}.delivery-location{gap:6px;margin-left:0}.location-pin{width:27px;height:27px}.delivery-location small{font-size:6px}.delivery-location strong{font-size:9px}.desktop-links,.header-actions>.login-link,.header-actions>.account-menu-wrap,.header-actions>.icon-action:first-child{display:none}.header-actions{gap:4px;margin-left:auto}.header-actions>.cart-action{display:grid;width:32px}.menu-toggle{display:block}.mobile-menu{display:block;padding:5px 17px 12px;border-top:1px solid var(--color-line);background:var(--color-surface)}.mobile-menu a{display:flex;justify-content:space-between;padding:11px 3px;color:var(--color-ink);text-decoration:none;border-bottom:1px solid var(--color-line);font-size:12px}.mobile-menu a:last-child{border:0}.mobile-menu a span{font-size:19px;color:var(--color-ink-faint);line-height:14px}.mobile-bottom-nav{position:fixed;z-index:45;left:0;right:0;bottom:0;display:grid;grid-template-columns:repeat(4,1fr);padding:6px 6px calc(6px + env(safe-area-inset-bottom));background:var(--color-surface);border-top:1px solid var(--color-line);box-shadow:0 -4px 15px color-mix(in srgb,var(--color-brand) 8%,transparent)}.mobile-bottom-nav a,.mobile-bottom-nav button{border:0;background:transparent;display:flex;align-items:center;justify-content:center;gap:4px;flex-direction:column;text-decoration:none;color:var(--color-ink-soft);font-size:11px;font-family:inherit;font-weight:600;min-height:48px;padding:4px 0}.mobile-bottom-nav a.active{color:var(--color-brand)}.mobile-bottom-nav a.active svg{stroke-width:2.3}}

	.account-menu-wrap{position:relative}
	.account-trigger{cursor:pointer;border:0;font:inherit}
	.account-trigger :global(.account-chevron){transition:transform .2s ease}
	.account-trigger :global(.account-chevron.open){transform:rotate(180deg)}
	.account-dropdown{position:absolute;right:0;top:calc(100% + 10px);width:min(280px,calc(100vw - 24px));background:var(--color-surface);border:1px solid var(--color-line);border-radius:14px;box-shadow:0 16px 40px rgba(15,23,42,.12);padding:8px;z-index:60}
	.account-dropdown-head{padding:12px 12px 10px;border-bottom:1px solid var(--color-line);margin-bottom:6px}
	.account-dropdown-head strong{display:block;font-size:14px;color:var(--color-ink);line-height:1.2}
	.account-dropdown-head span{display:block;font-size:12px;color:var(--color-ink-faint);margin-top:4px;word-break:break-word}
	.account-dropdown-item{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:10px;color:var(--color-ink-soft);text-decoration:none;font-size:14px;font-weight:600}
	.account-dropdown-item:hover{background:var(--color-purple-50);color:var(--color-brand)}
	.account-dropdown-divider{height:1px;background:var(--color-line);margin:6px 4px}
	.account-dropdown-item.logout{color:#dc2626}
	.account-dropdown-item.logout:hover{background:#fef2f2;color:#b91c1c}
	@media(max-width:760px){.account-dropdown{display:none}}
</style>
