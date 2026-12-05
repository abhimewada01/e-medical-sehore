import { dev } from '$app/environment';
import { env as publicEnv } from '$env/dynamic/public';
import { env as privateEnv } from '$env/dynamic/private';

function isLoopback(hostname: string) {
	return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
}

function parseOrigin(value?: string) {
	if (!value?.trim()) return null;
	try {
		const url = new URL(value);
		return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
	} catch {
		return null;
	}
}

export function getPublicAppUrl(requestUrl: URL) {
	const configuredUrl = parseOrigin(publicEnv.PUBLIC_APP_URL || process.env.PUBLIC_APP_URL);
	if (configuredUrl && (dev || !isLoopback(new URL(configuredUrl).hostname))) return configuredUrl;

	const renderUrl = parseOrigin(privateEnv.RENDER_EXTERNAL_URL || process.env.RENDER_EXTERNAL_URL);
	if (renderUrl) return renderUrl;

	return requestUrl.origin;
}
