<script lang="ts">
	import { ShoppingCart, Trash2, ArrowRight, Upload } from 'lucide-svelte';
	import { onMount } from 'svelte';

	type CartItem = { qty: number; name: string; price: number; rx: boolean; imageUrl?: string | null };
	let cart = $state<Record<string, CartItem>>({});
	let loaded = $state(false);

	onMount(() => {
		const readCart = () => {
			try {
				const raw = localStorage.getItem('emedCart');
				cart = raw ? JSON.parse(raw) : {};
			} catch { cart = {}; }
		};
		readCart();
		loaded = true;
		window.addEventListener('cart-updated', readCart);
		return () => window.removeEventListener('cart-updated', readCart);
	});

	const items = $derived(
		Object.entries(cart).map(([id, item]) => ({ id, ...item }))
	);

	const subtotal = $derived(items.reduce((sum, i) => sum + i.price * i.qty, 0));
	const totalUnits = $derived(items.reduce((sum, i) => sum + i.qty, 0));
	const hasRxItems = $derived(items.some(i => i.rx));

	function updateQty(id: string, qty: number) {
		if (qty < 1) {
			removeItem(id);
			return;
		}
		cart = { ...cart, [id]: { ...cart[id], qty } };
		localStorage.setItem('emedCart', JSON.stringify(cart));
		window.dispatchEvent(new CustomEvent('cart-updated'));
	}

	function removeItem(id: string) {
		const newCart = { ...cart };
		delete newCart[id];
		cart = newCart;
		localStorage.setItem('emedCart', JSON.stringify(newCart));
		window.dispatchEvent(new CustomEvent('cart-updated'));
	}

	function clearCart() {
		cart = {};
		localStorage.setItem('emedCart', '{}');
		window.dispatchEvent(new CustomEvent('cart-updated'));
	}
</script>

<svelte:head>
	<title>Cart – E-Medical Sehore</title>
</svelte:head>

<div class="cart-page">
	<h1 class="page-title">
		<ShoppingCart size={27} /> Shopping cart
		{#if items.length > 0}<span>({items.length} medicines · {totalUnits} units)</span>{/if}
	</h1>

	{#if !loaded}
		<div class="state-message">Loading cart…</div>
	{:else if items.length === 0}
		<div class="empty-cart">
			<div class="empty-icon" aria-hidden="true"><ShoppingCart size={48} strokeWidth={1.5} /></div>
			<h2>Your cart is empty</h2>
			<p>Browse our medicines and add items to your cart.</p>
			<a href="/shop">Shop medicines</a>
		</div>
	{:else}
		<div class="cart-grid">
			<div class="cart-items">
				{#each items as item}
					<article class="item-card">
						<div class="item-image">
							{#if item.imageUrl}<img src={item.imageUrl} alt={item.name} />{:else}<ShoppingCart size={22} />{/if}
						</div>
						<div class="item-info">
							<strong>{item.name}</strong>
							{#if item.rx}<span class="slip-badge">Slip required</span>{/if}
							<span class="price">₹{item.price.toFixed(2)} × {item.qty}</span>
						</div>
						<div class="item-actions">
							<div class="qty-control">
								<button type="button" aria-label="Decrease quantity" onclick={() => updateQty(item.id, item.qty - 1)}>−</button>
								<span>{item.qty}</span>
								<button type="button" aria-label="Increase quantity" onclick={() => updateQty(item.id, item.qty + 1)}>+</button>
							</div>
							<button type="button" class="remove-btn" aria-label={`Remove ${item.name} from cart`} title="Remove from cart" onclick={() => removeItem(item.id)}><Trash2 size={16} /></button>
						</div>
					</article>
				{/each}
				<button type="button" class="clear-btn" onclick={clearCart}><Trash2 size={14} /> Clear cart</button>
			</div>

			<aside class="summary">
				<h2>Order summary</h2>
				<div class="summary-lines">
					<div class="summary-line"><span>Subtotal ({items.length} medicines · {totalUnits} units)</span><span>₹{subtotal.toFixed(2)}</span></div>
					<div class="summary-line"><span>Delivery fee</span><span class="positive">{subtotal >= 500 ? 'FREE' : '₹40.00'}</span></div>
					<div class="summary-line total"><span>Total</span><span>₹{(subtotal + (subtotal >= 500 ? 0 : 40)).toFixed(2)}</span></div>
				</div>
				{#if hasRxItems}
					<div class="slip-note"><Upload size={15} /> Your cart contains medicines that need a doctor's slip. Upload it and select it at checkout.</div>
				{/if}
				<a href="/checkout" class="checkout-btn">Proceed to checkout <ArrowRight size={18} /></a>
				<a href="/shop" class="shop-link">Continue shopping</a>
			</aside>
		</div>
	{/if}
</div>

<style>
	/* Public footer already reserves space for the mobile bottom bar. */
	.cart-page { max-width: 1000px; margin: 0 auto; padding: 30px 20px 16px; }
	.page-title { display: flex; align-items: center; gap: 11px; margin: 0 0 22px; font-size: 25px; letter-spacing: -0.03em; }
	.page-title :global(svg) { color: var(--color-brand); }
	.page-title span { color: var(--color-ink-faint); font-size: 13px; font-weight: 500; }
	.state-message { text-align: center; padding: 64px 0; color: var(--color-ink-soft); }
	.empty-cart { text-align: center; padding: 56px 16px; border: 1px dashed var(--color-line-strong); border-radius: 16px; }
	.empty-icon { margin-bottom: 12px; color: var(--color-ink-faint); display: inline-flex; }
	.empty-cart h2 { margin: 0 0 6px; font-size: 19px; }
	.empty-cart p { margin: 0 0 20px; color: var(--color-ink-soft); font-size: 13px; }
	.empty-cart a { display: inline-block; background: var(--color-brand-deep); color: var(--color-brand-ink); border-radius: 10px; padding: 11px 20px; font-size: 13px; font-weight: 750; text-decoration: none; }
	.cart-grid { display: grid; grid-template-columns: minmax(0, 1fr) 310px; gap: 22px; align-items: start; }
	.cart-items { display: grid; gap: 10px; }
	.item-card { display: flex; align-items: center; gap: 13px; padding: 14px; border: 1px solid var(--color-line); border-radius: 14px; background: var(--color-surface); }
	.item-image { width: 62px; height: 62px; flex: none; display: grid; place-items: center; overflow: hidden; border: 1px solid var(--color-line); border-radius: 11px; background: var(--color-surface-raised); color: var(--color-ink-faint); }
	.item-image img { width: 100%; height: 100%; object-fit: contain; }
	.item-info { display: grid; gap: 4px; min-width: 0; flex: 1; }
	.item-info strong { color: var(--color-ink); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.slip-badge { width: fit-content; background: color-mix(in srgb, var(--color-warn) 14%, transparent); color: var(--color-warn); border-radius: 999px; padding: 3px 9px; font-size: 10px; font-weight: 700; }
	.price { color: var(--color-brand-bright); font-size: 13px; font-weight: 750; }
	.item-actions { display: flex; align-items: center; gap: 8px; flex: none; }
	.qty-control { display: flex; align-items: center; border: 1px solid var(--color-line-strong); border-radius: 9px; overflow: hidden; }
	.qty-control button { width: 30px; height: 32px; border: 0; background: transparent; color: var(--color-ink-soft); font-size: 16px; cursor: pointer; }
	.qty-control button:hover { background: var(--color-purple-100); color: var(--color-brand); }
	.qty-control span { min-width: 26px; text-align: center; color: var(--color-ink); font-size: 12px; font-weight: 700; }
	.remove-btn { width: 32px; height: 32px; display: grid; place-items: center; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--color-danger); cursor: pointer; }
	.remove-btn:hover { background: color-mix(in srgb, var(--color-danger) 12%, transparent); }
	.clear-btn { justify-self: end; display: inline-flex; align-items: center; gap: 6px; border: 0; background: transparent; color: var(--color-danger); font: inherit; font-size: 12px; cursor: pointer; }
	.summary { position: sticky; top: 90px; background: var(--color-surface); border: 1px solid var(--color-line); border-radius: 16px; padding: 20px; }
	.summary h2 { margin: 0 0 16px; font-size: 15px; }
	.summary-lines { display: grid; gap: 10px; margin-bottom: 16px; }
	.summary-line { display: flex; justify-content: space-between; gap: 12px; color: var(--color-ink-soft); font-size: 12px; }
	.summary-line .positive { color: var(--color-brand); }
	.summary-line.total { padding-top: 12px; border-top: 1px solid var(--color-line); color: var(--color-ink); font-size: 16px; font-weight: 800; }
	.summary-line.total span:last-child { color: var(--color-brand-bright); }
	.slip-note { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 14px; padding: 11px; border-radius: 10px; background: color-mix(in srgb, var(--color-warn) 8%, transparent); color: var(--color-warn); font-size: 11px; line-height: 1.5; }
	.slip-note :global(svg) { flex: none; }
	.checkout-btn { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; border-radius: 11px; background: var(--color-brand-deep); color: var(--color-brand-ink); font-size: 13px; font-weight: 750; text-decoration: none; }
	.checkout-btn:hover { background: #0b5f59; }
	.shop-link { display: block; margin-top: 12px; text-align: center; color: var(--color-brand); font-size: 12px; font-weight: 650; text-decoration: none; }
	@media (max-width: 820px) { .cart-grid { grid-template-columns: 1fr; } .summary { position: static; } }
	@media (max-width: 520px) { .cart-page { padding: 20px 14px 12px; } .page-title { font-size: 22px; } .item-card { padding: 12px; } .item-actions { flex-direction: column; } }
</style>
