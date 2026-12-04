<script lang="ts">
	import type { LayoutData } from './$types';
	import Navbar from '$lib/components/Navbar.svelte';
	import Footer from '$lib/components/Footer.svelte';

	let { data, children }: {  data: LayoutData; children: import("svelte").Snippet  } = $props();
</script>

<div class="min-h-screen flex flex-col bg-canvas">
	<Navbar user={data.user} />
	<div class="page-content flex-1">
		{@render children()}
	</div>
	<Footer />
</div>

<style>
	/* Mobile has a fixed bottom nav; keep just enough room so nothing hides behind it. */
	.page-content { padding-bottom: calc(60px + env(safe-area-inset-bottom)); }
	@media(min-width:761px){ .page-content { padding-bottom: 0; } }
</style>
