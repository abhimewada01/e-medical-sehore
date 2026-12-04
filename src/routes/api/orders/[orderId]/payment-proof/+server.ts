import { error } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { orders } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { isAdminRole } from '$lib/server/orders';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals }) => {
	if (!locals.user) error(401, 'Sign in to view payment proof');
	const [order] = await db.select().from(orders).where(eq(orders.id, params.orderId)).limit(1);
	if (!order || (order.customerId !== locals.user.id && !isAdminRole(locals.user.role))) error(404, 'Payment proof not found');
	if (!order.paymentProofKey) error(404, 'Payment proof not found');
	if (order.paymentProofKey.startsWith('local:')) {
		const localName = order.paymentProofKey.slice('local:'.length);
		const localMatch = /^([a-f0-9]{48})\.(jpg|png|webp)$/i.exec(localName);
		if (!localMatch) error(404, 'Payment proof not found');
		const mimeType = localMatch[2].toLowerCase() === 'jpg' ? 'image/jpeg' : `image/${localMatch[2].toLowerCase()}`;
		try {
			const bytes = await readFile(join(process.cwd(), 'uploads', 'payment-proofs', localName));
			return new Response(bytes, { headers: { 'Content-Type': mimeType, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
		} catch { error(404, 'Payment proof not found'); }
	}
	const match = /^payment-proofs\/([a-f0-9]{48})\.(jpg|png|webp)$/i.exec(order.paymentProofKey);
	if (!match) error(404, 'Payment proof not found');
	const mimeType = match[2].toLowerCase() === 'jpg' ? 'image/jpeg' : `image/${match[2].toLowerCase()}`;
	const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME } = process.env;
	if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME) error(503, 'Private file storage is not configured');
	const { S3Client, GetObjectCommand } = await import('@aws-sdk/client-s3');
	const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
	const client = new S3Client({ region: 'auto', endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
	const url = await getSignedUrl(client, new GetObjectCommand({ Bucket: R2_BUCKET_NAME, Key: order.paymentProofKey, ResponseContentType: mimeType, ResponseContentDisposition: 'inline' }), { expiresIn: 300 });
	return Response.redirect(url, 302);
};
