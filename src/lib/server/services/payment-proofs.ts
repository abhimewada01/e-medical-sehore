import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { randomBytes } from 'crypto';

const MAX_BYTES = 5 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function validImage(type: string, bytes: Uint8Array) {
	if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
	if (type === 'image/png') return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
	if (type === 'image/webp') return String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
	return false;
}

export async function savePaymentProof(file: File) {
	if (!file || file.size < 1 || file.size > MAX_BYTES) return { error: 'Choose a screenshot smaller than 5 MB.' as const };
	const extension = EXTENSIONS[file.type];
	if (!extension) return { error: 'Payment proof must be a JPG, PNG, or WebP image.' as const };
	const bytes = new Uint8Array(await file.arrayBuffer());
	if (!validImage(file.type, bytes)) return { error: 'The screenshot file could not be verified.' as const };
	const filename = `${randomBytes(24).toString('hex')}.${extension}`;
	const key = `payment-proofs/${filename}`;
	try {
		if (process.env.NODE_ENV === 'production') {
			const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME } = process.env;
			if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME) return { error: 'Private upload storage is not configured. Contact the pharmacy.' as const };
			const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
			const s3 = new S3Client({ region: 'auto', endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
			await s3.send(new PutObjectCommand({ Bucket: R2_BUCKET_NAME, Key: key, Body: Buffer.from(bytes), ContentType: file.type, ContentDisposition: `inline; filename="payment-proof.${extension}"` }));
		} else {
			const dir = join(process.cwd(), 'uploads', 'payment-proofs');
			await mkdir(dir, { recursive: true });
			await writeFile(join(dir, filename), Buffer.from(bytes), { flag: 'wx' });
			return { key: `local:${filename}`, mimeType: file.type };
		}
	} catch (error) {
		console.error('Payment proof storage failed:', error);
		return { error: 'We could not save your payment screenshot. Please try again or contact the pharmacy.' as const };
	}
	return { key, mimeType: file.type };
}
