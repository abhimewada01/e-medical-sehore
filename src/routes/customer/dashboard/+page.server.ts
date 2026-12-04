import { db } from '$lib/server/db';
import { orders, loyaltyWallets, notifications } from '$lib/server/db/schema';
import { and, eq, desc, ne } from 'drizzle-orm';
import type { PageServerLoad } from './$types';

const istDay = new Intl.DateTimeFormat('en-CA', {
	timeZone: 'Asia/Kolkata',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit'
});

function dayKey(date: Date): string {
	return istDay.format(date);
}

/** Consecutive days with an order, counting back from today (or yesterday). */
function orderStreak(dates: Date[]): number {
	const activeDays = new Set(dates.map(dayKey));
	if (activeDays.size === 0) return 0;

	let cursor = new Date();
	if (!activeDays.has(dayKey(cursor))) cursor = new Date(cursor.getTime() - 86_400_000);

	let streak = 0;
	while (activeDays.has(dayKey(cursor))) {
		streak += 1;
		if (streak > 3650) break;
		cursor = new Date(cursor.getTime() - 86_400_000);
	}
	return streak;
}

export const load: PageServerLoad = async ({ locals }) => {
	const userId = locals.user!.id;

	const [recentOrders, wallet, unreadCount, orderDates] = await Promise.all([
		db.select({
			id: orders.id,
			orderNumber: orders.orderNumber,
			status: orders.status,
			grandTotal: orders.grandTotal,
			paymentMethod: orders.paymentMethod,
			createdAt: orders.createdAt
		}).from(orders)
			.where(eq(orders.customerId, userId))
			.orderBy(desc(orders.createdAt))
			.limit(5),
		db.select().from(loyaltyWallets).where(eq(loyaltyWallets.userId, userId)).limit(1).then(r => r[0] ?? null),
		db.select({ id: notifications.id }).from(notifications)
			.where(eq(notifications.userId, userId))
			.then(r => r.filter(n => !(n as any).isRead).length),
		db.select({ createdAt: orders.createdAt }).from(orders)
			.where(and(eq(orders.customerId, userId), ne(orders.status, 'CANCELLED')))
			.orderBy(desc(orders.createdAt))
			.limit(1000)
	]);

	return { recentOrders, wallet, notificationCount: unreadCount, streakDays: orderStreak(orderDates.map(r => r.createdAt)) };
};
