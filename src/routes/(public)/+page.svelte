<script lang="ts">
	import type { PageData } from './$types';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { ArrowRight, BadgeCheck, ChevronLeft, ChevronRight, Clock3, Microscope, PackageCheck, Pill, ShieldCheck, Upload, Truck } from 'lucide-svelte';

	let { data }: { data: PageData } = $props();
	let activeSlide = $state(0);
	let cartCount = $state(0);
	let brandScroller: HTMLDivElement | undefined = $state();
	let addedMedicine = $state<Record<string, boolean>>({});
	type SearchProduct = { id: string; name: string; genericName: string | null; brandName: string | null; imageUrl: string | null; stockQuantity: number; discountedPrice: string | null; price: string | null; requiresPrescription: boolean; dosageForm: string; isDemo?: boolean };
	let searchQuery = $state('');
	let searchOpen = $state(false);
	let searchLoading = $state(false);
	let searchSuggestions = $state<{ products: SearchProduct[]; compositions: string[] }>({ products: [], compositions: [] });
	let searchTimer: ReturnType<typeof setTimeout>;
	let searchRequest: AbortController | undefined;

	const slides = [
		{ eyebrow: 'YOUR NEIGHBOURHOOD PHARMACY', title: 'Everyday health,\ncloser to home.', copy: 'Order genuine medicines and wellness essentials from your local Sehore pharmacy.', cta: 'Shop medicines', href: '/shop', tone: 'mint' },
		{ eyebrow: 'A QUICKER WAY TO REFILL', title: 'Your medicines,\non your schedule.', copy: 'Find your regular medicines in a few taps and get them delivered to your door.', cta: 'Browse medicines', href: '/shop', tone: 'rose' },
		{ eyebrow: 'UPLOAD SLIP', title: 'Got a prescription?\nWe can help.', copy: 'Share your slip with our pharmacy team. A licensed pharmacist reviews it within 1 hour.', cta: 'Upload Slip', href: '/customer/prescriptions', tone: 'blue' }
	];

	const categoryPresentation: Record<string, { sub: string; photo: number }> = {
		tablets: { sub: 'Medicines & more', photo: 0 },
		syrups: { sub: 'Easy-to-take formats', photo: 1 },
		vitamins: { sub: 'Everyday health', photo: 2 },
		'baby-care': { sub: 'For little ones', photo: 3 },
		devices: { sub: 'Care at home', photo: 4 },
		skincare: { sub: 'Feel good daily', photo: 5 },
		wellness: { sub: 'Feel your best', photo: 2 },
		'sexual-wellness': { sub: 'Private & confidential', photo: 4 }
	};
	const categoryCards = $derived(
		(data.categories ?? []).filter((category) => category.isActive && category.slug !== 'devices').map((category, index) => ({
			slug: category.slug,
			label: category.name,
			sub: categoryPresentation[category.slug]?.sub ?? 'Explore products',
			photo: categoryPresentation[category.slug]?.photo ?? index % 6
		}))
	);
	const topOffers = $derived([...data.featuredMedicines]
		.filter((med) => Number(med.discountedPrice) < Number(med.price))
		.sort((a, b) => (Number(b.price) - Number(b.discountedPrice)) / Number(b.price) - (Number(a.price) - Number(a.discountedPrice)) / Number(a.price))
		.slice(0, 8));
	const newArrivals = $derived([...data.featuredMedicines]
		.sort((a, b) => new Date((b as any).createdAt || 0).getTime() - new Date((a as any).createdAt || 0).getTime())
		.slice(0, 8));
	const brandRows = $derived.by(() => {
		const map = new Map<string, PageData['featuredMedicines']>();
		for (const med of data.featuredMedicines) {
			const brand = (med.brandName || 'Other').trim();
			if (!map.has(brand)) map.set(brand, []);
			map.get(brand)!.push(med);
		}
		return [...map.entries()]
			.filter(([, items]) => items.length > 0)
			.sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
			.map(([brand, items]) => ({ brand, items: items.slice(0, 8) }));
	});
	const brandProducts = $derived(brandRows.flatMap((row) => row.items.map((medicine) => ({ ...medicine, brand: row.brand }))));
	const categoryRows = $derived.by(() => {
		const map = new Map<string, { name: string; slug: string; items: PageData['featuredMedicines'] }>();
		for (const med of data.featuredMedicines) {
			const slug = (med as any).categorySlug || 'other';
			const name = (med as any).categoryName || 'Other';
			if (!map.has(slug)) map.set(slug, { name, slug, items: [] });
			map.get(slug)!.items.push(med);
		}
		return [...map.values()].filter((g) => g.items.length > 0).map((g) => ({ ...g, items: g.items.slice(0, 8) }));
	});

	function discountPercent(med: PageData['featuredMedicines'][number]) {
		const price = Number(med.price);
		return price > 0 ? Math.round(((price - Number(med.discountedPrice)) / price) * 100) : 0;
	}

	function addToCart(med: PageData['featuredMedicines'][number], event: MouseEvent) {
		event.preventDefault();
		event.stopPropagation();
		let cart: Record<string, { qty: number; name: string; price: number; rx: boolean; imageUrl?: string | null }>;
		try { cart = JSON.parse(localStorage.getItem('emedCart') || '{}'); } catch { cart = {}; }
		if (cart[med.id]) cart[med.id].qty += 1;
		else cart[med.id] = { qty: 1, name: med.name, price: Number(med.discountedPrice), rx: med.requiresPrescription, imageUrl: med.imageUrl };
		localStorage.setItem('emedCart', JSON.stringify(cart));
		cartCount = Object.values(cart).reduce((sum, item) => sum + item.qty, 0);
		window.dispatchEvent(new CustomEvent('cart-updated', { detail: cart }));
		addedMedicine[med.id] = true;
		window.setTimeout(() => addedMedicine[med.id] = false, 1600);
	}

	function moveSlide(direction: number) {
		activeSlide = (activeSlide + direction + slides.length) % slides.length;
	}

	function scrollBrands(direction: number) {
		brandScroller?.scrollBy({ left: direction * Math.max(240, brandScroller.clientWidth * 0.75), behavior: 'smooth' });
	}

	function updateSearchSuggestions(value: string) {
		searchQuery = value;
		searchOpen = true;
		clearTimeout(searchTimer);
		searchRequest?.abort();
		const query = value.trim();
		if (query.length < 2) {
			searchLoading = false;
			searchSuggestions = { products: [], compositions: [] };
			return;
		}
		searchLoading = true;
		searchTimer = setTimeout(async () => {
			const controller = new AbortController();
			searchRequest = controller;
			try {
				const response = await fetch(`/api/medicines?q=${encodeURIComponent(query)}&limit=6`, { signal: controller.signal });
				if (!response.ok) throw new Error('Search request failed');
				searchSuggestions = await response.json();
			} catch (cause) {
				if (!(cause instanceof DOMException && cause.name === 'AbortError')) searchSuggestions = { products: [], compositions: [] };
			} finally {
				if (!controller.signal.aborted) searchLoading = false;
			}
		}, 220);
	}

	function submitSearch(query = searchQuery) {
		const normalized = query.trim();
		if (!normalized) return;
		searchOpen = false;
		goto(`/shop?q=${encodeURIComponent(normalized)}`);
	}

	function addSuggestedMedicine(med: SearchProduct) {
		if (med.stockQuantity < 1) return;
		let cart: Record<string, { qty: number; name: string; price: number; rx: boolean; imageUrl?: string | null }>;
		try { cart = JSON.parse(localStorage.getItem('emedCart') || '{}'); } catch { cart = {}; }
		if (cart[med.id]) cart[med.id].qty += 1;
		else cart[med.id] = { qty: 1, name: med.name, price: Number(med.discountedPrice), rx: med.requiresPrescription, imageUrl: med.imageUrl };
		localStorage.setItem('emedCart', JSON.stringify(cart));
		cartCount = Object.values(cart).reduce((sum, item) => sum + item.qty, 0);
		window.dispatchEvent(new CustomEvent('cart-updated', { detail: cart }));
	}

	onMount(() => {
		const readCart = () => {
			try { cartCount = Object.values(JSON.parse(localStorage.getItem('emedCart') || '{}')).reduce((sum: number, item: any) => sum + (item.qty || 0), 0); } catch { cartCount = 0; }
		};
		readCart();
		window.addEventListener('cart-updated', readCart);
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const timer = reduceMotion ? undefined : window.setInterval(() => moveSlide(1), 6000);
		return () => { if (timer) window.clearInterval(timer); window.removeEventListener('cart-updated', readCart); };
	});
</script>

<svelte:head>
	<title>E-Medical Sehore — Your neighbourhood online pharmacy</title>
	<meta name="description" content="Order genuine medicines and healthcare essentials online in Sehore. Browse our pharmacy or upload a prescription for support." />
	<meta name="theme-color" content="#f5f9f8" />
</svelte:head>

<main class="storefront">
	<h1 class="sr-only">E-Medical Sehore — online pharmacy and doctor connect in Sehore</h1>
	<section class="welcome-strip"><div class="welcome-inner"><span class="open-dot"></span><span>Serving Sehore & nearby areas</span><span class="strip-separator">·</span><span>Care that comes to you</span><a href="/customer/prescriptions">Upload a slip <ArrowRight size={14} /></a></div></section>

	<section class="search-wrap" aria-label="Search medicines">
		<form action="/shop" method="get" class="search-box" onsubmit={() => searchOpen = false}>
			<Pill size={20} class="search-pill" aria-hidden="true" />
			<input type="search" name="q" value={searchQuery} oninput={(event) => updateSearchSuggestions(event.currentTarget.value)} onfocus={() => { if (searchQuery.trim().length >= 2) searchOpen = true; }} onkeydown={(event) => { if (event.key === 'Escape') searchOpen = false; }} placeholder="Search medicines, brands & more" aria-label="Search medicines, brands and products" aria-autocomplete="list" aria-expanded={searchOpen} aria-controls="medicine-search-suggestions" />
			<button type="submit" aria-label="Search"><span>Search</span><ArrowRight size={17} /></button>
		</form>
		{#if searchOpen && searchQuery.trim().length >= 2}
			<div id="medicine-search-suggestions" class="search-suggestions" role="region" aria-label="Search suggestions">
				<div class="search-suggestion-heading">Searching for <button type="button" onclick={() => submitSearch()}>{searchQuery.trim()}</button></div>
				<div class="suggestion-columns">
					<section class="suggestion-products" aria-label="Suggested products">
						<div class="suggestion-title">Suggested products <button type="button" onclick={() => submitSearch()}>View all</button></div>
						{#if searchLoading}<p class="suggestion-empty">Searching medicines…</p>
						{:else if searchSuggestions.products.length === 0}<p class="suggestion-empty">No matching products. Press Enter to search all.</p>
						{:else}
							{#each searchSuggestions.products as med (med.id)}
								<div class="suggestion-product">
									<a href={med.isDemo ? '/shop?q=Paracetamol' : `/shop/${med.id}`} class="suggestion-product-link" onclick={() => searchOpen = false}>
										{#if med.imageUrl}<img src={med.imageUrl} alt="" />{:else}<span class="suggestion-product-placeholder"><Pill size={18} /></span>{/if}
										<span><strong>{med.name}</strong><small>{med.dosageForm}{med.genericName ? ` · ${med.genericName}` : ''}</small></span>
									</a>
									<div class="suggestion-product-action"><span>{med.isDemo ? 'Demo · price pending' : `₹${Number(med.discountedPrice).toFixed(2)}`}</span><button type="button" disabled={med.isDemo || med.stockQuantity < 1} onclick={() => addSuggestedMedicine(med)}>{med.isDemo ? 'Demo only' : med.stockQuantity < 1 ? 'Unavailable' : 'Add to cart'}</button></div>
								</div>
							{/each}
						{/if}
					</section>
					<section class="suggestion-compositions" aria-label="Suggested compositions">
						<div class="suggestion-title">Suggested compositions <button type="button" onclick={() => submitSearch()}>View all</button></div>
						{#if searchSuggestions.compositions.length}
							{#each searchSuggestions.compositions as composition (composition)}<button class="composition-suggestion" type="button" onclick={() => submitSearch(composition)}>{composition}</button>{/each}
						{:else}<p class="suggestion-empty">{searchLoading ? 'Searching compositions…' : 'No matching compositions'}</p>{/if}
					</section>
				</div>
			</div>
		{/if}
		<p class="search-hint"><ShieldCheck size={14} /> Genuine medicines from trusted distributors</p>
	</section>

	<section class="promo-section" aria-label="Featured promotions">
		<div class="promo-card {slides[activeSlide].tone}">
			{#if activeSlide === 0}<img class="promo-photo" src="/pharmacy-hero.png" alt="A friendly pharmacist in a bright pharmacy" />{/if}
			<div class="promo-copy">
				<div class="promo-eyebrow"><span></span>{slides[activeSlide].eyebrow}</div>
				<h2>{slides[activeSlide].title}</h2>
				<p>{slides[activeSlide].copy}</p>
				<a class="promo-cta" href={slides[activeSlide].href}>{slides[activeSlide].cta}<ArrowRight size={17} /></a>
			</div>
			<div class="slide-controls">
				<button class="slide-arrow" aria-label="Previous promotion" onclick={() => moveSlide(-1)}><ChevronLeft size={18} /></button>
				<div class="slide-dots" aria-label="Choose promotion">{#each slides as slide, i}<button class:active={activeSlide === i} aria-label="Promotion {i + 1}: {slide.eyebrow}" aria-current={activeSlide === i ? 'true' : undefined} onclick={() => activeSlide = i}></button>{/each}</div>
				<button class="slide-arrow" aria-label="Next promotion" onclick={() => moveSlide(1)}><ChevronRight size={18} /></button>
			</div>
		</div>
	</section>

	<section class="promise-row" aria-label="Pharmacy benefits">
		<div class="promise"><span class="promise-icon green"><BadgeCheck size={20} /></span><div><strong>Trusted medicines</strong><small>Quality you can count on</small></div></div>
		<div class="promise"><span class="promise-icon orange"><Truck size={20} /></span><div><strong>Local delivery</strong><small>Across Sehore & nearby</small></div></div>
		<div class="promise"><span class="promise-icon blue"><Clock3 size={20} /></span><div><strong>Simple ordering</strong><small>Shop whenever you need</small></div></div>
	</section>

	<section class="content-section categories-section">
		<div class="section-heading"><div><span class="section-kicker">FIND WHAT YOU NEED</span><h2>Shop by category</h2><p>Everyday essentials, all in one place.</p></div><a class="see-all" href="/shop">All categories <ArrowRight size={16} /></a></div>
		<div class="category-grid">
			{#each categoryCards as category}
				<a href={`/shop?category=${category.slug}`} class="category-card"><span class="category-photo photo-{category.photo}" role="img" aria-label={category.label}></span><span class="category-label">{category.label}</span><span class="category-sub">{category.sub}</span></a>
			{/each}
		</div>
	</section>

	{#if data.featuredMedicines.length > 0}
	<section class="content-section medicines-section">
		<div class="section-heading"><div><span class="section-kicker">CAREFULLY SELECTED FOR YOU</span><h2>Best Sellers</h2><p>Popular picks from your local pharmacy.</p></div><a class="see-all" href="/shop">Shop all <ArrowRight size={16} /></a></div>
		<div class="medicine-grid shelf-grid">
			{#each data.featuredMedicines.slice(0, 8) as med}
				<div class="medicine-card">
					<a href="/shop/{med.id}" class="medicine-card-link">
						<div class="medicine-image">{#if med.imageUrl}<img src={med.imageUrl} alt={med.name} loading="lazy" />{:else}<div class="medicine-placeholder"><span class="pill-shape"><Pill size={28} /></span><span>Quality healthcare</span></div>{/if}{#if med.requiresPrescription}<span class="rx-tag">Prescription</span>{/if}</div>
						<div class="medicine-title"><span class="medicine-form">{med.dosageForm}{#if med.strength} · {med.strength}{/if}</span><h3>{med.name}</h3></div>
					</a>
					<div class="medicine-info"><div class="price-row"><strong>₹{Number(med.discountedPrice).toFixed(2)}</strong>{#if Number(med.price) > Number(med.discountedPrice)}<del>₹{Number(med.price).toFixed(2)}</del>{/if}</div>{#if med.stockQuantity === 0}<span class="stock-note">Currently unavailable</span>{:else}<button type="button" class="add-button" onclick={(event) => addToCart(med, event)}><span>{addedMedicine[med.id] ? 'Added to cart' : 'Add to cart'}</span><span class="add-plus">{addedMedicine[med.id] ? '✓' : '+'}</span></button>{/if}</div>
				</div>
			{/each}
		</div>
		<a href="/shop" class="mobile-shop-all">Browse all medicines <ArrowRight size={16} /></a>
	</section>
	{/if}

	{#if newArrivals.length > 0}
	<section class="content-section arrivals-section">
		<div class="section-heading"><div><span class="section-kicker">FRESH FROM THE PHARMACY</span><h2>New Arrivals</h2><p>Recently added medicines and healthcare essentials.</p></div><a class="see-all" href="/shop">View all <ArrowRight size={16} /></a></div>
		<div class="medicine-grid shelf-grid">
			{#each newArrivals as med}
				<div class="medicine-card">
					<a href="/shop/{med.id}" class="medicine-card-link">
						<div class="medicine-image">{#if med.imageUrl}<img src={med.imageUrl} alt={med.name} loading="lazy" />{:else}<div class="medicine-placeholder"><span class="pill-shape"><Pill size={28} /></span><span>Quality healthcare</span></div>{/if}{#if med.requiresPrescription}<span class="rx-tag">Prescription</span>{/if}<span class="new-tag">New</span></div>
						<div class="medicine-title"><span class="medicine-form">{med.dosageForm}{#if med.strength} · {med.strength}{/if}</span><h3>{med.name}</h3></div>
					</a>
					<div class="medicine-info"><div class="price-row"><strong>₹{Number(med.discountedPrice).toFixed(2)}</strong>{#if Number(med.price) > Number(med.discountedPrice)}<del>₹{Number(med.price).toFixed(2)}</del>{/if}</div>{#if med.stockQuantity === 0}<span class="stock-note">Currently unavailable</span>{:else}<button type="button" class="add-button" onclick={(event) => addToCart(med, event)}><span>{addedMedicine[med.id] ? 'Added to cart' : 'Add to cart'}</span><span class="add-plus">{addedMedicine[med.id] ? '✓' : '+'}</span></button>{/if}</div>
				</div>
			{/each}
		</div>
	</section>
	{/if}

	{#if topOffers.length > 0}
	<section class="content-section offers-section">
		<div class="section-heading"><div><span class="section-kicker">SAVE ON EVERYDAY ESSENTIALS</span><h2>Top Offers</h2><p>Great prices on selected products.</p></div><a class="see-all" href="/shop">View all <ArrowRight size={16} /></a></div>
		<div class="medicine-grid shelf-grid">
			{#each topOffers as med}
				<div class="medicine-card">
					<a href="/shop/{med.id}" class="medicine-card-link">
						<div class="medicine-image">{#if med.imageUrl}<img src={med.imageUrl} alt={med.name} loading="lazy" />{:else}<div class="medicine-placeholder"><span class="pill-shape"><Pill size={28} /></span><span>Quality healthcare</span></div>{/if}{#if med.requiresPrescription}<span class="rx-tag">Prescription</span>{/if}<span class="offer-badge">Save {discountPercent(med)}%</span></div>
						<div class="medicine-title"><span class="medicine-form">{med.dosageForm}{#if med.strength} · {med.strength}{/if}</span><h3>{med.name}</h3></div>
					</a>
					<div class="medicine-info"><div class="price-row"><strong>₹{Number(med.discountedPrice).toFixed(2)}</strong><del>₹{Number(med.price).toFixed(2)}</del></div><button type="button" class="add-button" onclick={(event) => addToCart(med, event)}><span>{addedMedicine[med.id] ? 'Added to cart' : 'Add to cart'}</span><span class="add-plus">{addedMedicine[med.id] ? '✓' : '+'}</span></button></div>
				</div>
			{/each}
		</div>
	</section>
	{/if}

	{#if brandProducts.length > 0}
	<section class="content-section brand-section">
		<div class="section-heading"><div><span class="section-kicker">SHOP BY BRAND</span><h2>Popular Brands</h2><p>Trusted brands available at your local Sehore pharmacy.</p></div><a class="see-all" href="/shop">See more <ArrowRight size={16} /></a></div>
		<div class="brand-carousel-wrap">
			<div class="medicine-grid product-grid brand-product-grid brand-product-carousel" bind:this={brandScroller}>
			{#each brandProducts as med}
				<div class="medicine-card">
					<a href="/shop/{med.id}" class="medicine-card-link">
						<div class="medicine-image">{#if med.imageUrl}<img src={med.imageUrl} alt={med.name} loading="lazy" />{:else}<div class="medicine-placeholder"><span class="pill-shape"><Pill size={28} /></span><span>Quality healthcare</span></div>{/if}{#if med.requiresPrescription}<span class="rx-tag">Prescription</span>{/if}</div>
						<div class="medicine-title"><span class="brand-product-name">{med.brand}</span><span class="medicine-form">{med.dosageForm}{#if med.strength} · {med.strength}{/if}</span><h3>{med.name}</h3></div>
					</a>
					<div class="medicine-info"><div class="price-row"><strong>₹{Number(med.discountedPrice).toFixed(2)}</strong>{#if Number(med.price) > Number(med.discountedPrice)}<del>₹{Number(med.price).toFixed(2)}</del>{/if}</div>{#if med.stockQuantity === 0}<span class="stock-note">Currently unavailable</span>{:else}<button type="button" class="add-button" onclick={(event) => addToCart(med, event)}><span>{addedMedicine[med.id] ? 'Added to cart' : 'Add to cart'}</span><span class="add-plus">{addedMedicine[med.id] ? '✓' : '+'}</span></button>{/if}</div>
				</div>
		{/each}
			</div>
			<button type="button" class="brand-carousel-next" aria-label="Scroll to more popular brands" onclick={() => scrollBrands(1)}><ChevronRight size={24} /></button>
		</div>
	</section>
	{/if}

	{#if categoryRows.length > 0}
	<section class="content-section category-rows-section">
		<div class="section-heading"><div><span class="section-kicker">BROWSE BY CATEGORY</span><h2>Shop by Health Needs</h2><p>Find medicines and essentials by category.</p></div><a class="see-all" href="/shop">All categories <ArrowRight size={16} /></a></div>
		{#each categoryRows as row}
			<div class="sub-row">
				<div class="sub-row-head"><h3>{row.name}</h3><a href={`/shop?category=${row.slug}`}>View all <ArrowRight size={14} /></a></div>
				<div class="medicine-grid shelf-grid">
					{#each row.items as med}
						<div class="medicine-card">
							<a href="/shop/{med.id}" class="medicine-card-link">
								<div class="medicine-image">{#if med.imageUrl}<img src={med.imageUrl} alt={med.name} loading="lazy" />{:else}<div class="medicine-placeholder"><span class="pill-shape"><Pill size={28} /></span><span>Quality healthcare</span></div>{/if}{#if med.requiresPrescription}<span class="rx-tag">Prescription</span>{/if}</div>
								<div class="medicine-title"><span class="medicine-form">{med.dosageForm}{#if med.strength} · {med.strength}{/if}</span><h3>{med.name}</h3></div>
							</a>
							<div class="medicine-info"><div class="price-row"><strong>₹{Number(med.discountedPrice).toFixed(2)}</strong>{#if Number(med.price) > Number(med.discountedPrice)}<del>₹{Number(med.price).toFixed(2)}</del>{/if}</div>{#if med.stockQuantity === 0}<span class="stock-note">Currently unavailable</span>{:else}<button type="button" class="add-button" onclick={(event) => addToCart(med, event)}><span>{addedMedicine[med.id] ? 'Added to cart' : 'Add to cart'}</span><span class="add-plus">{addedMedicine[med.id] ? '✓' : '+'}</span></button>{/if}</div>
						</div>
					{/each}
				</div>
			</div>
		{/each}
	</section>
	{/if}

	{#if data.featuredMedicines.length > 0}
	<section class="content-section all-medicines-section">
		<div class="section-heading"><div><span class="section-kicker">EXPLORE OUR PHARMACY</span><h2>All Medicines</h2><p>Browse medicines and healthcare essentials available in Sehore.</p></div><a class="see-all" href="/shop">View all <ArrowRight size={16} /></a></div>
		<div class="medicine-grid product-grid">
			{#each data.featuredMedicines as med}
				<div class="medicine-card">
					<a href="/shop/{med.id}" class="medicine-card-link">
						<div class="medicine-image">{#if med.imageUrl}<img src={med.imageUrl} alt={med.name} loading="lazy" />{:else}<div class="medicine-placeholder"><span class="pill-shape"><Pill size={28} /></span><span>Quality healthcare</span></div>{/if}{#if med.requiresPrescription}<span class="rx-tag">Prescription</span>{/if}{#if Number(med.price) > Number(med.discountedPrice)}<span class="offer-badge">Save {discountPercent(med)}%</span>{/if}</div>
						<div class="medicine-title"><span class="medicine-form">{med.dosageForm}{#if med.strength} · {med.strength}{/if}</span><h3>{med.name}</h3></div>
					</a>
					<div class="medicine-info"><div class="price-row"><strong>₹{Number(med.discountedPrice).toFixed(2)}</strong>{#if Number(med.price) > Number(med.discountedPrice)}<del>₹{Number(med.price).toFixed(2)}</del>{/if}</div>{#if med.stockQuantity === 0}<span class="stock-note">Currently unavailable</span>{:else}<button type="button" class="add-button" onclick={(event) => addToCart(med, event)}><span>{addedMedicine[med.id] ? 'Added to cart' : 'Add to cart'}</span><span class="add-plus">{addedMedicine[med.id] ? '✓' : '+'}</span></button>{/if}</div>
				</div>
			{/each}
		</div>
		<div class="all-medicines-cta"><a href="/shop" class="promo-cta">View all medicines <ArrowRight size={17} /></a></div>
	</section>
	{/if}

	<section class="content-section quick-help-section" aria-labelledby="quick-help-title">
		<div class="section-heading"><div><span class="section-kicker">WE’RE HERE TO HELP</span><h2 id="quick-help-title">Quick Order &amp; Help</h2></div></div>
		<a href="/customer/prescriptions" class="quick-help-card"><span class="quick-help-icon"><Upload size={22} /></span><span class="quick-help-copy"><strong>Upload Slip</strong><small>Pharmacist review within 1 hour</small></span><ArrowRight size={21} class="quick-help-arrow" /></a>
	</section>

	<section class="trust-footer"><div><ShieldCheck size={17} /><span>Your information is handled with care</span></div><span class="trust-divider"></span><div><PackageCheck size={17} /><span>Quality products from trusted suppliers</span></div><span class="trust-divider"></span><div><Microscope size={17} /><span>Prescription medicines require a valid prescription</span></div></section>
</main>

<style>
	.storefront{--ink:var(--color-ink);--muted:var(--color-ink-soft);--green:var(--color-brand);--green-dark:var(--color-brand-deep);--line:var(--color-line);--canvas:var(--color-surface);background:var(--color-surface);color:var(--ink);font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;padding-bottom:22px}.welcome-strip{height:38px;background:var(--color-surface);border-bottom:1px solid var(--color-surface-raised)}.welcome-inner{height:100%;max-width:1180px;margin:auto;display:flex;align-items:center;gap:9px;padding:0 24px;font-size:11px;color:var(--color-ink-soft)}.open-dot,.promo-eyebrow span{width:7px;height:7px;border-radius:50%;background:var(--color-brand);display:inline-block}.welcome-inner>a{margin-left:auto;text-decoration:none;color:var(--color-brand);display:flex;align-items:center;gap:5px;font-weight:650}.strip-separator{color:var(--color-ink-faint)}.search-wrap{max-width:1180px;margin:auto;padding:20px 24px 13px}.search-box{height:54px;border:1px solid var(--color-line);border-radius:13px;display:flex;align-items:center;gap:12px;padding:5px 6px 5px 16px;box-shadow:0 4px 15px color-mix(in srgb, var(--color-surface-raised) 4%, transparent);background:var(--color-surface)}.search-pill{color:var(--color-brand);flex:none}.search-box input{border:0;outline:0;min-width:0;flex:1;font-size:16px;min-height:44px;color:var(--ink);background:transparent}.search-box input::placeholder{color:var(--color-ink-faint)}.search-box button{min-height:44px;border:0;border-radius:9px;background:var(--green);color:var(--color-brand-ink);padding:0 17px;display:flex;align-items:center;gap:8px;font-weight:650;font-size:13px;cursor:pointer}.search-box button:hover,.upload-button:hover{background:var(--green-dark)}.search-hint{margin:9px 0 0 3px;color:var(--color-ink-soft);font-size:10px;display:flex;align-items:center;gap:6px}.search-hint svg{color:var(--color-brand)}.promo-section{max-width:1180px;padding:12px 24px 0;margin:0 auto}.promo-card{min-height:300px;border-radius:20px;position:relative;overflow:hidden;background:var(--color-surface);display:flex;align-items:center}.promo-card:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,var(--color-surface) 0%,color-mix(in srgb, var(--color-surface) 93%, transparent) 37%,color-mix(in srgb, var(--color-surface) 61%, transparent) 57%,transparent 79%);pointer-events:none}.promo-card.rose{background:linear-gradient(115deg,color-mix(in srgb, var(--color-warn) 14%, var(--color-surface)),color-mix(in srgb, var(--color-warn) 14%, var(--color-surface)) 55%,color-mix(in srgb, var(--color-warn) 14%, var(--color-surface)))}.promo-card.rose:after{background:radial-gradient(ellipse at 78% 52%,color-mix(in srgb, var(--color-warn) 14%, var(--color-surface)) 0,transparent 42%),linear-gradient(90deg,color-mix(in srgb, var(--color-warn) 14%, var(--color-surface)) 0%,color-mix(in srgb, color-mix(in srgb, var(--color-warn) 14%, var(--color-surface)) 93%, transparent) 40%,color-mix(in srgb, color-mix(in srgb, var(--color-warn) 14%, var(--color-surface)) 53%, transparent) 67%,transparent)}.promo-card.blue{background:linear-gradient(115deg,color-mix(in srgb, var(--color-info) 12%, var(--color-surface)),color-mix(in srgb, var(--color-info) 12%, var(--color-surface)) 55%,color-mix(in srgb, var(--color-info) 12%, var(--color-surface)))}.promo-card.blue:after{background:radial-gradient(ellipse at 78% 52%,color-mix(in srgb, var(--color-info) 12%, var(--color-surface)) 0,transparent 42%),linear-gradient(90deg,color-mix(in srgb, var(--color-info) 12%, var(--color-surface)) 0%,color-mix(in srgb, color-mix(in srgb, var(--color-info) 12%, var(--color-surface)) 93%, transparent) 40%,color-mix(in srgb, color-mix(in srgb, var(--color-info) 12%, var(--color-surface)) 53%, transparent) 67%,transparent)}.promo-photo{position:absolute;right:0;top:0;width:76%;height:100%;object-fit:cover;object-position:center 43%}.promo-copy{position:relative;z-index:1;max-width:480px;padding:38px 0 55px 52px}.promo-eyebrow{font-size:9px;letter-spacing:.15em;font-weight:750;color:var(--color-ink-soft);display:flex;align-items:center;gap:8px}.promo-copy h2{white-space:pre-line;font-size:clamp(30px,4vw,46px);line-height:1.09;letter-spacing:-.045em;margin:16px 0 11px;font-weight:720;color:var(--color-ink)}.promo-copy p{color:var(--color-ink-soft);max-width:340px;font-size:13px;line-height:1.65;margin:0 0 19px}.promo-cta{display:inline-flex;align-items:center;gap:10px;min-height:44px;text-decoration:none;background:var(--color-brand-deep);color:var(--color-brand-ink);border-radius:9px;padding:11px 16px;font-size:13px;font-weight:650;font-size:12px}.slide-controls{position:absolute;z-index:2;left:51px;bottom:19px;display:flex;align-items:center;gap:11px}.slide-arrow{width:27px;height:27px;border-radius:50%;border:1px solid var(--color-line-strong);background:color-mix(in srgb, var(--color-surface) 72%, transparent);color:var(--color-ink-soft);display:grid;place-items:center;cursor:pointer}.slide-dots{display:flex;align-items:center;gap:10px}.slide-dots button{position:relative;width:7px;height:7px;border:0;border-radius:10px;padding:0;background:var(--color-line-strong);cursor:pointer;transition:all .2s}.slide-dots button::after{content:"";position:absolute;inset:-7px;border-radius:999px}.slide-dots button.active{width:20px;background:var(--color-brand-deep)}.promise-row{max-width:1132px;margin:18px auto 0;padding:0 24px;display:grid;grid-template-columns:repeat(3,1fr);background:var(--color-surface)}.promise{display:flex;align-items:center;gap:11px;padding:11px 16px;border-right:1px solid var(--line)}.promise:last-child{border:0}.promise-icon{width:39px;height:39px;border-radius:12px;display:grid;place-items:center;flex:none}.promise-icon.green{background:var(--color-surface-raised);color:var(--color-brand)}.promise-icon.orange{background:color-mix(in srgb, var(--color-warn) 14%, var(--color-surface));color:var(--color-warn)}.promise-icon.blue{background:color-mix(in srgb, var(--color-info) 12%, var(--color-surface));color:var(--color-info)}.promise strong,.promise small{display:block}.promise strong{font-size:11px;font-weight:680}.promise small{font-size:10px;color:var(--color-ink-faint);margin-top:3px}.upload-card{max-width:1132px;margin:14px auto 0;padding:19px 22px;border:1px solid var(--color-line);border-radius:15px;background:linear-gradient(110deg,var(--color-surface),var(--color-surface));display:flex;align-items:center;gap:15px}.upload-icon{width:45px;height:45px;border-radius:13px;background:var(--color-surface-raised);color:var(--color-brand);display:grid;place-items:center;flex:none}.upload-copy{flex:1}.upload-copy>span,.section-kicker{color:var(--color-brand);font-size:9px;letter-spacing:.13em;font-weight:750}.upload-copy h2{font-size:16px;margin:4px 0 3px;letter-spacing:-.02em}.upload-copy p{font-size:11px;color:var(--color-ink-soft);margin:0}.upload-button{display:flex;align-items:center;gap:8px;text-decoration:none;background:var(--green);color:var(--color-brand-ink);border-radius:9px;padding:11px 15px;font-size:11px;font-weight:650;white-space:nowrap}.content-section{max-width:1132px;margin:0 auto;padding:40px 24px 0}.section-heading{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:17px}.section-heading h2{font-size:22px;letter-spacing:-.035em;margin:5px 0 4px;font-weight:700}.section-heading p{margin:0;font-size:11px;color:var(--color-ink-faint)}.see-all{color:var(--color-brand);text-decoration:none;font-size:11px;display:flex;align-items:center;gap:7px;font-weight:650;padding-bottom:4px}.category-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}.category-card{--cat:var(--color-surface-raised);--accent:var(--color-surface-raised);position:relative;min-height:121px;border-radius:14px;padding:14px 12px;text-decoration:none;color:var(--ink);background:var(--cat);border:1px solid color-mix(in srgb,var(--accent) 7%,var(--color-surface));transition:transform .18s,box-shadow .18s;overflow:hidden}.category-card:hover{transform:translateY(-3px);box-shadow:0 8px 20px color-mix(in srgb, var(--color-surface-raised) 6%, transparent)}.category-card.mint{--cat:var(--color-surface-raised);--accent:var(--color-surface-raised)}.category-card.peach{--cat:var(--color-surface-raised);--accent:var(--color-warn)}.category-card.pink{--cat:color-mix(in srgb, var(--color-warn) 14%, var(--color-surface));--accent:var(--color-warn)}.category-card.yellow{--cat:color-mix(in srgb, var(--color-warn) 14%, var(--color-surface));--accent:var(--color-warn)}.category-card.blue{--cat:var(--color-surface-raised);--accent:var(--color-info)}.category-card.lavender{--cat:var(--color-surface-raised);--accent:var(--color-brand)}.category-icon{height:39px;width:39px;border-radius:12px;background:color-mix(in srgb, var(--color-surface) 66%, transparent);color:var(--accent);display:grid;place-items:center;margin-bottom:12px}.category-label,.category-sub{display:block}.category-label{font-size:12px;font-weight:690}.category-sub{font-size:9px;color:var(--color-ink-faint);margin-top:4px}.category-arrow{position:absolute;right:12px;top:18px;color:var(--accent);opacity:.65}.medicines-section{padding-top:40px}.medicine-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.medicine-card{border:1px solid var(--color-line);border-radius:13px;overflow:hidden;text-decoration:none;color:inherit;background:var(--color-surface);transition:box-shadow .2s,transform .2s;min-width:0}.medicine-card:hover{box-shadow:0 8px 22px color-mix(in srgb, var(--color-surface-raised) 7%, transparent);transform:translateY(-2px)}.medicine-image{height:145px;background:var(--color-surface);position:relative;display:grid;place-items:center;overflow:hidden}.medicine-image img{width:100%;height:100%;object-fit:contain;padding:14px}.medicine-placeholder{display:flex;flex-direction:column;align-items:center;gap:9px;color:var(--color-ink-faint);font-size:9px}.pill-shape{width:53px;height:53px;border-radius:18px;background:var(--color-surface);color:var(--color-brand);box-shadow:0 3px 16px color-mix(in srgb, var(--color-surface-raised) 4%, transparent);display:grid;place-items:center}.rx-tag{position:absolute;left:9px;top:9px;background:color-mix(in srgb, var(--color-warn) 14%, var(--color-surface));color:var(--color-warn);border-radius:5px;padding:4px 6px;font-size:8px;font-weight:650}.medicine-info{padding:11px 12px 12px}.medicine-form{font-size:9px;color:var(--color-ink-faint)}.medicine-info h3{height:34px;overflow:hidden;font-size:12px;line-height:1.4;margin:5px 0 8px;font-weight:650}.price-row{display:flex;align-items:baseline;gap:7px}.price-row strong{font-size:14px;color:var(--color-brand-bright)}.price-row del{font-size:10px;color:var(--color-ink-faint)}.add-button{margin-top:10px;width:100%;height:31px;border:1px solid var(--color-line-strong);background:var(--color-surface);color:var(--color-brand);border-radius:7px;font-size:10px;font-weight:650;display:flex;justify-content:space-between;align-items:center;padding:0 9px;cursor:pointer}.add-button:hover{background:var(--color-surface-raised)}.add-plus{font-size:19px;font-weight:400;line-height:1}.stock-note{display:block;font-size:10px;color:var(--color-danger);margin-top:11px}.mobile-shop-all{display:none}@media(max-width:760px){.mobile-shop-all{display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;margin-top:14px;color:var(--color-brand);font-size:12px;font-weight:650;text-decoration:none}}.care-band{max-width:1084px;margin:38px auto 0;padding:22px 27px;border-radius:16px;background:var(--color-surface);display:flex;align-items:center;gap:23px}.care-illustration{position:relative;width:72px;height:72px;display:grid;place-items:center;flex:none}.care-circle{width:64px;height:64px;border-radius:50%;background:var(--color-purple-100);color:var(--color-brand);display:grid;place-items:center}.care-sparkle{position:absolute;top:0;right:1px;width:25px;height:25px;border-radius:50%;background:color-mix(in srgb, var(--color-warn) 14%, var(--color-surface));color:var(--color-warn);display:grid;place-items:center}.care-copy{flex:1}.care-copy h2{font-size:18px;letter-spacing:-.025em;margin:5px 0}.care-copy p{font-size:11px;color:var(--color-ink-soft);margin:0}.care-link{display:flex;align-items:center;gap:8px;padding:10px 13px;border:1px solid var(--color-line-strong);border-radius:8px;color:var(--color-brand);text-decoration:none;font-size:10px;font-weight:650;white-space:nowrap}.trust-footer{max-width:1084px;margin:21px auto 0;padding:0 15px;display:flex;align-items:center;justify-content:center;gap:17px;color:var(--color-ink-faint)}.trust-footer div{display:flex;align-items:center;gap:7px;font-size:9px}.trust-footer svg{color:var(--color-brand)}.trust-divider{height:14px;width:1px;background:var(--color-line)}
	@media(max-width:760px){.storefront{padding-bottom:0}.welcome-strip{height:33px}.welcome-inner{padding:0 17px;font-size:10px}.welcome-inner>a{font-size:0;gap:0}.welcome-inner>a svg{width:16px;height:16px}.search-wrap{padding:12px 16px 8px}.search-box{height:48px;border-radius:11px;padding-left:12px;gap:8px}.search-box input{font-size:12px}.search-box button{min-height:44px;min-width:44px;padding:0 12px}.search-box button span{display:none}.search-hint{font-size:9px;margin-top:7px}.promo-section{padding:8px 16px 0}.promo-card{min-height:277px;border-radius:15px;align-items:flex-start}.promo-card:after{background:linear-gradient(90deg,var(--color-surface) 0%,color-mix(in srgb, var(--color-surface) 96%, transparent) 40%,color-mix(in srgb, var(--color-surface) 71%, transparent) 65%,color-mix(in srgb, var(--color-surface) 33%, transparent) 100%)}.promo-photo{width:100%;object-position:62% center;opacity:.72}.promo-copy{padding:28px 20px 64px;max-width:340px}.promo-eyebrow{font-size:11px}.promo-copy h2{font-size:34px;margin:14px 0 9px}.promo-copy p{font-size:13px;line-height:1.55;max-width:250px;margin-bottom:15px}.promo-cta{font-size:10px;padding:10px 12px}.slide-controls{left:19px;bottom:15px}.slide-arrow{width:25px;height:25px}.promise-row{padding:0 12px;margin-top:11px;grid-template-columns:repeat(3,1fr)}.promise{padding:8px 5px;gap:6px;border-right:0;justify-content:center}.promise-icon{width:31px;height:31px;border-radius:10px}.promise-icon svg{width:16px}.promise strong{font-size:9px;white-space:nowrap}.promise small{font-size:8px;white-space:nowrap}.upload-card{margin:12px 16px 0;padding:13px 12px;gap:10px;border-radius:12px}.upload-icon{width:38px;height:38px;border-radius:11px}.upload-icon svg{width:19px}.upload-copy>span{font-size:7px}.upload-copy h2{font-size:13px;margin:3px 0}.upload-copy p{font-size:9px;line-height:1.4;max-width:210px}.upload-button{font-size:0;padding:10px;border-radius:9px;gap:0}.upload-button svg{width:17px;height:17px}.content-section{padding:29px 16px 0}.section-heading{margin-bottom:13px;align-items:flex-end}.section-kicker{font-size:8px}.section-heading h2{font-size:19px;margin:4px 0 3px}.section-heading p{font-size:9px}.see-all{font-size:9px;gap:3px;white-space:nowrap}.see-all svg{width:13px}.category-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.category-card{min-height:100px;border-radius:12px;padding:10px 9px}.category-icon{width:33px;height:33px;margin-bottom:9px}.category-icon svg{width:20px}.category-label{font-size:10px}.category-sub{font-size:8px;margin-top:3px}.category-arrow{top:13px;right:9px}.category-arrow svg{width:12px}.medicines-section{padding-top:29px}.medicine-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.medicine-image{height:128px}.medicine-info{padding:9px}.medicine-info h3{font-size:11px;height:31px}.medicine-form{font-size:8px}.price-row strong{font-size:13px}.add-button{min-height:44px;font-size:12px}.care-band{margin:27px 16px 0;padding:16px 14px;gap:12px;border-radius:13px}.care-illustration{width:48px;height:48px}.care-circle{width:44px;height:44px}.care-circle svg{width:28px}.care-sparkle{width:20px;height:20px}.care-sparkle svg{width:12px}.care-copy h2{font-size:13px;line-height:1.3}.care-copy p{font-size:9px;line-height:1.45}.care-link{font-size:0;padding:9px;gap:0}.care-link svg{width:16px}.trust-footer{margin:16px 17px 0;padding-bottom:6px;gap:8px;flex-wrap:wrap}.trust-footer div{font-size:8px}.trust-footer div:nth-of-type(2),.trust-divider:nth-of-type(2){display:none}.trust-footer svg{width:14px}}
	@media(max-width:390px){.welcome-inner{font-size:9px;gap:6px}.promo-card{min-height:255px}.promo-copy{padding-left:16px}.promo-copy h2{font-size:30px}.promise{flex-direction:column;text-align:center;gap:4px}.promise small{font-size:7px}.upload-card{gap:8px}.upload-copy p{max-width:160px}.category-label{font-size:12px}.medicine-image{height:112px}}
	@media(prefers-reduced-motion:reduce){.category-card,.medicine-card,.slide-dots button{transition:none}}
	.category-card{padding:0;min-height:0;background:var(--color-surface);border:1px solid var(--color-line);border-radius:14px;display:block}.category-photo{display:block;width:100%;aspect-ratio:1.5;background-image:url('/category-photos.png');background-size:300% 200%;background-repeat:no-repeat}.category-photo.photo-0{background-position:0% 0%}.category-photo.photo-1{background-position:50% 0%}.category-photo.photo-2{background-position:100% 0%}.category-photo.photo-3{background-position:0% 100%}.category-photo.photo-4{background-position:50% 100%}.category-photo.photo-5{background-position:100% 100%}.category-label{padding:9px 10px 0;font-size:12px}.category-sub{padding:0 10px 10px;font-size:9px}.category-arrow,.category-icon{display:none}.upload-break{display:none}.quick-order{display:none}
	@media(max-width:760px){.welcome-strip{display:none}.search-wrap{position:sticky;top:59px;z-index:35;max-width:none;padding:9px 16px 10px;background:var(--color-surface);border-bottom:1px solid var(--color-surface-raised);box-shadow:0 3px 8px color-mix(in srgb, var(--color-surface-raised) 3%, transparent)}.search-box{height:52px;border:1.5px solid var(--color-line-strong);border-radius:10px;box-shadow:none;padding-left:12px}.search-pill{display:none}.search-box input{font-size:16px;min-height:44px}.search-box button{min-width:44px;min-height:44px;background:transparent;color:var(--color-ink-soft);padding:0 10px;display:grid;place-items:center}.search-box button svg{width:20px;height:20px}.search-hint{display:none}.promo-section{padding-top:12px}.promo-card{min-height:205px;border-radius:9px;align-items:flex-start}.promo-card:after{background:linear-gradient(90deg,var(--color-surface) 0%,color-mix(in srgb, var(--color-surface) 93%, transparent) 37%,color-mix(in srgb, var(--color-surface) 48%, transparent) 65%,transparent 100%)}.promo-photo{width:100%;object-position:62% center;opacity:.82}.promo-copy{padding:22px 16px 53px;max-width:255px}.promo-eyebrow{font-size:11px;letter-spacing:.11em}.promo-copy h2{font-size:26px;line-height:1.1;margin:10px 0 7px}.promo-copy p{font-size:13px;line-height:1.45;max-width:220px;margin:0 0 12px}.promo-cta{font-size:12px;min-height:44px;padding:10px 14px;border-radius:8px}.slide-controls{left:auto;right:12px;bottom:11px;gap:5px}.slide-arrow{display:none}.slide-dots{gap:4px}.slide-dots button{width:44px;height:44px;display:grid;place-items:center;background:transparent;border:0;padding:0;cursor:pointer}.slide-dots button::before{content:'';width:8px;height:8px;border-radius:999px;background:var(--color-line-strong);display:block}.slide-dots button.active,.slide-dots button.active{width:44px;height:44px}.slide-dots button.active::before{background:var(--color-brand);width:20px}.promise-row{display:none}.upload-card{margin:13px 16px 0;padding:14px 14px;border:0;border-radius:8px;background:var(--color-surface);box-shadow:0 2px 8px color-mix(in srgb, var(--color-surface-raised) 9%, transparent);gap:10px}.upload-icon{display:none}.upload-copy>span,.upload-copy p{display:none}.upload-copy h2{font-size:16px;line-height:1.2;margin:0;font-weight:650;text-transform:none}.upload-break{display:block}.upload-button{flex:none;min-width:81px;justify-content:center;background:var(--color-brand-deep);border-radius:24px;padding:11px 14px;font-size:0;gap:0}.upload-button span{font-size:10px;text-transform:uppercase}.upload-button svg{display:none}.content-section{padding-top:25px}.section-heading{margin-bottom:13px}.section-heading .section-kicker,.section-heading p,.section-heading .see-all{display:none}.section-heading h2{font-size:21px;margin:0;font-weight:650;letter-spacing:-.025em}.category-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 10px}.category-card{border:0;border-radius:0;overflow:visible}.category-photo{aspect-ratio:1.02;border-radius:13px}.category-label{padding:8px 1px 0;font-size:11px;font-weight:550}.category-sub{display:none}.medicines-section{padding-top:31px}.care-band{margin-top:24px}.quick-order{position:fixed;z-index:42;right:14px;bottom:78px;display:flex;align-items:center;gap:10px;border-radius:28px;background:var(--color-brand-deep);color:var(--color-ink);padding:11px 17px 11px 12px;text-decoration:none;font-size:12px;font-weight:550;box-shadow:0 6px 18px color-mix(in srgb, var(--color-surface-raised) 15%, transparent)}.quick-order-icon{width:31px;height:31px;border-radius:50%;background:var(--color-surface);color:var(--color-ink);display:grid;place-items:center}}
	@media(max-width:390px){.promo-card{min-height:193px}.promo-copy{padding-left:13px}.promo-copy h2{font-size:24px}.promo-copy p{font-size:12px;max-width:185px}.category-grid{gap:10px 8px}.category-photo{border-radius:11px}.category-label{font-size:10px}.upload-copy h2{font-size:14px}.upload-card{padding:13px 12px}.upload-button{min-width:72px;padding:10px 11px}}
	.medicine-card{display:flex;flex-direction:column}.medicine-card-link{display:block;color:inherit;text-decoration:none}.medicine-title{padding:0 12px}.medicine-info{margin-top:auto}
	@media(max-width:760px){.medicine-title{padding:0 9px}}
	.shelf-grid{display:flex;gap:16px;overflow-x:auto;overscroll-behavior-inline:contain;scroll-snap-type:x mandatory;padding:0 2px 9px;scrollbar-width:thin}
	.shelf-grid .medicine-card{flex:0 0 calc((100% - 64px)/5);min-width:190px;max-width:240px;scroll-snap-align:start;border:1px solid var(--color-line);border-radius:16px;overflow:hidden;background:var(--color-surface);box-shadow:0 3px 10px color-mix(in srgb, var(--color-surface-raised) 4%, transparent)}
	.shelf-grid .medicine-image{height:190px;background:var(--color-surface)}
	.shelf-grid .medicine-image img{object-fit:contain;padding:8px}
	.shelf-grid .medicine-title{padding:6px 11px 9px}
	.shelf-grid .medicine-title h3{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:38px;font-size:14px;line-height:1.35}
	.shelf-grid .medicine-info{padding:0 11px 11px}
	.offer-badge{position:absolute;left:9px;top:9px;padding:4px 7px;border-radius:6px;background:color-mix(in srgb, var(--color-warn) 14%, var(--color-surface));color:var(--color-warn);font-size:10px;font-weight:700}
	.quick-help-section{padding-top:30px}
	.quick-help-card{min-height:76px;display:flex;align-items:center;gap:14px;padding:12px 15px;border-radius:16px;background:linear-gradient(105deg,var(--color-surface-raised) 0%,color-mix(in srgb, var(--color-info) 12%, var(--color-surface)) 52%,color-mix(in srgb, var(--color-warn) 14%, var(--color-surface)) 100%);box-shadow:0 3px 10px color-mix(in srgb, var(--color-surface-raised) 7%, transparent);color:var(--color-ink);text-decoration:none;transition:transform .18s ease,box-shadow .18s ease}
	.quick-help-card:hover{transform:translateY(-1px);box-shadow:0 6px 15px color-mix(in srgb, var(--color-surface-raised) 9%, transparent)}
	.quick-help-icon{width:42px;height:42px;display:grid;place-items:center;flex:none;border-radius:11px;background:var(--color-brand);color:var(--color-brand-ink)}
	.quick-help-copy{display:grid;gap:3px;flex:1}
	.quick-help-copy strong{font-size:15px;font-weight:650}
	.quick-help-copy small{font-size:12px;color:var(--color-ink-soft)}
	.quick-help-arrow{color:var(--color-ink);flex:none}
	@media(max-width:760px){.shelf-grid{gap:12px;margin-right:-16px;padding-right:16px}.shelf-grid .medicine-card{flex-basis:42vw;min-width:165px;max-width:220px}.shelf-grid .medicine-image{height:155px}.shelf-grid .medicine-title h3{font-size:12px;min-height:33px}.shelf-grid .medicine-info{padding:0 9px 9px}.shelf-grid .medicine-title{padding:5px 9px 8px}.quick-help-section{padding-top:26px}.quick-help-section .section-heading{margin-bottom:12px}.quick-help-section .section-heading h2{font-size:19px}.quick-help-card{min-height:70px;padding:10px 12px;border-radius:14px}.quick-help-icon{width:38px;height:38px}.quick-help-copy strong{font-size:13px}.quick-help-copy small{font-size:11px}}
	.search-wrap{position:relative;top:auto;z-index:36}.search-suggestions{position:absolute;top:calc(100% - 20px);left:24px;right:24px;z-index:70;max-height:min(70vh,620px);overflow:auto;background:var(--color-surface);border:1px solid var(--color-line);border-radius:15px;box-shadow:0 16px 45px color-mix(in srgb, var(--color-surface-raised) 13%, transparent);padding:16px 18px;color:var(--color-ink)}.search-suggestion-heading{font-size:13px;margin:0 0 13px;color:var(--color-ink-soft)}.search-suggestion-heading button{border:0;border-radius:5px;background:var(--color-surface-raised);color:var(--color-brand);padding:4px 8px;font:inherit;font-weight:650;cursor:pointer}.suggestion-columns{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(230px,.8fr);gap:18px}.suggestion-title{display:flex;justify-content:space-between;align-items:center;padding-bottom:9px;border-bottom:1px solid var(--color-surface-raised);color:var(--color-warn);font-size:13px;font-weight:600;text-transform:capitalize}.suggestion-title button{border:0;background:transparent;color:var(--color-info);font:inherit;font-weight:600;cursor:pointer}.suggestion-product{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid var(--color-surface)}.suggestion-product-link{min-width:0;display:flex;align-items:center;gap:10px;color:inherit;text-decoration:none}.suggestion-product-link img,.suggestion-product-placeholder{width:42px;height:42px;object-fit:contain;border-radius:8px;background:var(--color-surface);flex:none}.suggestion-product-placeholder{display:grid;place-items:center;color:var(--color-brand)}.suggestion-product-link>span:last-child{min-width:0}.suggestion-product-link strong,.suggestion-product-link small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.suggestion-product-link strong{font-size:12px;font-weight:600}.suggestion-product-link small{margin-top:4px;color:var(--color-ink-faint);font-size:10px}.suggestion-product-action{display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex:none}.suggestion-product-action>span{font-size:11px;color:var(--color-ink-soft)}.suggestion-product-action button{border:0;background:transparent;color:var(--color-danger);font-size:10px;font-weight:650;text-transform:uppercase;cursor:pointer}.suggestion-product-action button:disabled{color:var(--color-ink-faint);cursor:not-allowed}.composition-suggestion{display:block;width:100%;padding:12px 2px;text-align:left;border:0;border-bottom:1px solid var(--color-surface);background:var(--color-surface);color:var(--color-ink-soft);font:inherit;font-size:12px;cursor:pointer}.composition-suggestion:hover,.suggestion-product:hover{background:var(--color-surface)}.suggestion-empty{padding:12px 2px;color:var(--color-ink-faint);font-size:12px}.search-box:focus-within{border-color:var(--color-brand);box-shadow:0 0 0 3px color-mix(in srgb, var(--color-brand) 13%, transparent)}
	@media(max-width:760px){.search-suggestions{top:calc(100% - 10px);left:10px;right:10px;max-height:68vh;border-radius:0 0 13px 13px;padding:13px 12px}.suggestion-columns{grid-template-columns:1fr;gap:13px}.suggestion-compositions{border-top:1px solid var(--color-surface);padding-top:10px}.suggestion-product-link strong{max-width:42vw}}
	/* Home product grid - e-commerce style */
	.content-section{max-width:1180px;margin:0 auto;padding:34px 24px 0}
	.section-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:18px}
	.section-kicker{display:block;font-size:11px;font-weight:700;letter-spacing:.12em;color:var(--color-brand);margin-bottom:6px}
	.section-heading h2{margin:0;font-size:28px;line-height:1.15;color:var(--color-ink);letter-spacing:-.02em}
	.section-heading p{margin:6px 0 0;color:var(--color-ink-soft);font-size:14px}
	.see-all{display:inline-flex;align-items:center;gap:6px;color:var(--color-brand);font-size:14px;font-weight:650;text-decoration:none;white-space:nowrap;min-height:44px}
	.see-all:hover{color:var(--color-brand-deep)}
	.mobile-shop-all{display:none}
	.medicine-grid.product-grid{display:grid;gap:16px;grid-template-columns:repeat(4,minmax(0,1fr))}
	.product-grid .medicine-card{border:1px solid var(--color-line);border-radius:16px;overflow:hidden;background:var(--color-surface);box-shadow:0 3px 10px color-mix(in srgb, var(--color-surface-raised) 4%, transparent);display:flex;flex-direction:column;min-width:0}
	.product-grid .medicine-image{height:190px;background:var(--color-surface);position:relative;display:flex;align-items:center;justify-content:center}
	.product-grid .medicine-image img{width:100%;height:100%;object-fit:contain;padding:10px}
	.product-grid .medicine-title{padding:8px 12px 10px}
	.product-grid .medicine-title h3{margin:4px 0 0;font-size:14px;line-height:1.35;color:var(--color-ink);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:38px}
	.product-grid .medicine-info{padding:0 12px 12px;margin-top:auto}
	.brand-section .product-grid{gap:14px}
	.brand-carousel-wrap{position:relative}
	.medicine-grid.product-grid.brand-product-carousel{display:flex;gap:14px;overflow-x:auto;overscroll-behavior-inline:contain;scroll-snap-type:x mandatory;scrollbar-width:none;padding:2px 52px 8px 2px}
	.brand-product-carousel::-webkit-scrollbar{display:none}
	.brand-product-carousel .medicine-card{flex:0 0 205px;scroll-snap-align:start}
	.brand-carousel-next{position:absolute;z-index:2;right:4px;top:50%;transform:translateY(-50%);width:44px;height:54px;display:grid;place-items:center;border:1px solid var(--color-line);border-radius:14px;background:var(--color-surface);color:var(--color-brand);box-shadow:0 3px 14px color-mix(in srgb,var(--color-ink) 15%,transparent);cursor:pointer}
	.brand-carousel-next:hover{background:var(--color-brand);color:var(--color-brand-ink)}
	.brand-section .see-all{border:1px solid var(--color-line);border-radius:999px;padding:0 15px;background:var(--color-surface);box-shadow:0 2px 7px color-mix(in srgb,var(--color-surface-raised) 5%,transparent)}
	.brand-section .see-all:hover{border-color:var(--color-brand);background:color-mix(in srgb,var(--color-brand) 5%,var(--color-surface))}
	.brand-product-name{display:block;margin-bottom:5px;color:var(--color-brand);font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
	.medicine-image{position:relative;overflow:hidden}
	.medicine-placeholder{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--color-ink-faint);font-size:11px;background:linear-gradient(180deg,color-mix(in srgb,var(--color-brand) 4%,var(--color-surface)),var(--color-surface))}
	.pill-shape{width:52px;height:52px;border-radius:16px;background:color-mix(in srgb,var(--color-brand) 10%,var(--color-surface));color:var(--color-brand);display:grid;place-items:center}
	.medicine-form{font-size:11px;color:var(--color-ink-faint);text-transform:uppercase;letter-spacing:.04em;font-weight:600}
	.rx-tag{position:absolute;right:9px;top:9px;padding:4px 7px;border-radius:6px;background:color-mix(in srgb,var(--color-info) 12%,var(--color-surface));color:var(--color-info);font-size:10px;font-weight:700}
	.product-grid .rx-tag{max-width:calc(100% - 18px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
	.price-row{display:flex;align-items:baseline;gap:8px;margin-bottom:10px}
	.price-row strong{font-size:18px;color:var(--color-ink);line-height:1}
	.price-row del{font-size:13px;color:var(--color-ink-faint)}
	.add-button{width:100%;min-height:42px;border:1px solid var(--color-brand);border-radius:10px;background:var(--color-surface);color:var(--color-brand);font:inherit;font-size:13px;font-weight:650;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:0 12px;transition:background .15s,color .15s}
	.add-button>span:first-child{flex:1;min-width:0;text-align:center;overflow-wrap:anywhere;line-height:1.2}
	.add-button:hover{background:var(--color-brand);color:var(--color-brand-ink)}
	.add-plus{flex:0 0 auto;font-size:18px;line-height:1;font-weight:500}
	.stock-note{display:block;font-size:12px;color:var(--color-ink-faint);padding:10px 0}
	.all-medicines-cta{display:flex;justify-content:center;margin-top:24px}
	.all-medicines-cta .promo-cta{display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:12px 24px;border-radius:10px;background:var(--color-brand);color:var(--color-brand-ink);text-decoration:none;font-weight:650;font-size:14px}
	.all-medicines-cta .promo-cta:hover{background:var(--color-brand-deep)}
	@media(max-width:1024px){.product-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
	@media(max-width:1100px){.medicine-grid.product-grid.brand-product-carousel{display:flex;grid-template-columns:none;gap:12px;padding-right:50px}.brand-product-carousel .medicine-card{flex:0 0 clamp(165px,42vw,215px)}.brand-product-grid .medicine-title h3{overflow-wrap:anywhere}.brand-product-grid .price-row{flex-wrap:wrap;gap:4px 8px}.brand-product-grid .price-row strong{font-size:clamp(14px,4vw,18px)}}
	@media(max-width:760px){
		.content-section{padding:26px 16px 0}
		.section-heading{margin-bottom:14px;align-items:flex-start}
		.section-heading h2{font-size:22px}
		.section-heading p{font-size:12px}
		.see-all{font-size:12px}
		.mobile-shop-all{display:inline-flex;align-items:center;gap:6px;margin-top:14px;color:var(--color-brand);font-size:13px;font-weight:650;text-decoration:none;min-height:44px}
		.product-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
		.all-medicines-section .medicine-grid.product-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
		.product-grid .medicine-image{height:150px}
		.product-grid .medicine-title{padding:6px 9px 8px}
		.product-grid .medicine-title h3{font-size:12px;min-height:33px}
		.product-grid .medicine-info{padding:0 9px 9px}
		.price-row strong{font-size:16px}
		.price-row del{font-size:12px}
		.add-button{min-height:40px;font-size:12px;padding:0 10px}
		.all-medicines-cta{margin-top:18px}
	}
	@media(max-width:390px){.product-grid .medicine-image{height:132px}}
	.new-tag{position:absolute;left:9px;top:9px;padding:4px 7px;border-radius:6px;background:color-mix(in srgb,var(--color-brand) 14%,var(--color-surface));color:var(--color-brand);font-size:10px;font-weight:700}
	.sub-row{margin-top:22px}
	.sub-row:first-of-type{margin-top:0}
	.sub-row-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
	.sub-row-head h3{margin:0;font-size:18px;color:var(--color-ink);font-weight:700}
	.sub-row-head a{display:inline-flex;align-items:center;gap:4px;color:var(--color-brand);font-size:13px;font-weight:650;text-decoration:none;min-height:44px;white-space:nowrap}
	.sub-row-head a:hover{color:var(--color-brand-deep)}
	@media(max-width:760px){.sub-row{margin-top:18px}.sub-row-head h3{font-size:15px}.sub-row-head a{font-size:12px}}
	.category-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
	@media(max-width:1024px){.category-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
	@media(max-width:760px){.category-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}}
</style>
