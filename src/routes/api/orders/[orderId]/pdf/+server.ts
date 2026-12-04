import { error } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { orders, orderItems, prescriptions } from '$lib/server/db/schema';
import { buildOrderInvoicePdf } from '$lib/server/pdf/order-invoice';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals }) => {
	if (!locals.user) error(401, 'Please sign in to download this invoice.');

	const [order] = await db.select().from(orders)
		.where(and(eq(orders.id, params.orderId), eq(orders.customerId, locals.user.id)))
		.limit(1);
	if (!order) error(404, 'Order not found');

	const items = await db.select({
		medicineName: orderItems.medicineName,
		quantity: orderItems.quantity,
		unitPrice: orderItems.unitPrice,
		totalPrice: orderItems.totalPrice
	}).from(orderItems).where(eq(orderItems.orderId, order.id));

	let prescriptionFilename: string | null = null;
	if (order.prescriptionId) {
		const [prescription] = await db.select({ originalFilename: prescriptions.originalFilename })
			.from(prescriptions).where(eq(prescriptions.id, order.prescriptionId)).limit(1);
		prescriptionFilename = prescription?.originalFilename ?? null;
	}

	const snapshot = order.addressSnapshot as Record<string, unknown> | null;
	const addressLines = order.fulfillmentType === 'PICKUP'
		? ['Medical store pickup', 'Sehore, Madhya Pradesh']
		: [
				String(snapshot?.addressLine1 ?? ''),
				String(snapshot?.addressLine2 ?? ''),
				[snapshot?.landmark, snapshot?.city ?? 'Sehore', snapshot?.state ?? 'Madhya Pradesh']
					.filter(Boolean).join(', ')
			].filter((line) => line.trim().length > 0);

	const pdf = buildOrderInvoicePdf({
		orderNumber: order.orderNumber,
		createdAt: order.createdAt,
		status: order.status,
		fulfillmentType: order.fulfillmentType,
		customerName: String(snapshot?.recipientName ?? locals.user.fullName ?? 'Customer'),
		addressLines,
		items,
		totalMrp: order.totalMrp,
		totalDiscount: order.totalDiscount,
		loyaltyCoinsRedeemed: order.loyaltyCoinsRedeemed,
		loyaltyCoinsDiscount: order.loyaltyCoinsDiscount,
		deliveryFee: order.deliveryFee,
		grandTotal: order.grandTotal,
		paymentMethod: order.paymentMethod,
		paymentStatus: order.paymentStatus,
		pickupToken: order.pickupToken,
		prescriptionFilename
	});

	return new Response(pdf as BodyInit, {
		headers: {
			'Content-Type': 'application/pdf',
			'Content-Disposition': `attachment; filename="invoice-${order.orderNumber}.pdf"`,
			'Cache-Control': 'private, no-store'
		}
	});
};
