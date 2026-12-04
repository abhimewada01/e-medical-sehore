/**
 * Tiny single-page PDF invoice writer.
 *
 * Orders must always download as exactly one page, so the layout is fixed to
 * A4 portrait and the item list is capped with a summary line when needed.
 * No external PDF package or font file is required (base-14 Helvetica).
 */

type InvoiceItem = {
	medicineName: string;
	quantity: number;
	unitPrice: string | number;
	totalPrice: string | number;
};

export type OrderInvoice = {
	orderNumber: string;
	createdAt: Date | string;
	status: string;
	fulfillmentType?: string;
	customerName: string;
	addressLines: string[];
	items: InvoiceItem[];
	totalMrp: string | number;
	totalDiscount: string | number;
	loyaltyCoinsRedeemed?: number;
	loyaltyCoinsDiscount: string | number;
	deliveryFee: string | number;
	grandTotal: string | number;
	paymentMethod: string;
	paymentStatus: string;
	pickupToken?: string | null;
	prescriptionFilename?: string | null;
};

const ENCODER = new TextEncoder();
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;

function safeText(value: unknown): string {
	return String(value ?? '')
		.replace(/₹/g, 'Rs.')
		.replace(/[–—]/g, '-')
		.replace(/[‘’]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/[^\x20-\x7E]/g, '?');
}

function escapePdfText(value: string): string {
	return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function money(value: string | number): string {
	const amount = Number(value);
	return `Rs.${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
}

function truncate(value: string, max: number): string {
	return value.length <= max ? value : `${value.slice(0, max - 1)}.`;
}

function wrap(value: string, max: number): string[] {
	const words = value.split(/\s+/).filter(Boolean);
	const lines: string[] = [];
	let current = '';
	for (const word of words) {
		if (!current) current = word;
		else if (`${current} ${word}`.length <= max) current += ` ${word}`;
		else {
			lines.push(current);
			current = word;
		}
	}
	if (current) lines.push(current);
	return lines.length ? lines : [''];
}

export function buildOrderInvoicePdf(invoice: OrderInvoice): Uint8Array {
	const TEAL: [number, number, number] = [0.06, 0.36, 0.33];
	const INK: [number, number, number] = [0.06, 0.17, 0.15];
	const MUTED: [number, number, number] = [0.36, 0.47, 0.45];
	const LINE: [number, number, number] = [0.85, 0.91, 0.89];
	const WHITE: [number, number, number] = [1, 1, 1];

	let content = '';
	const rgb = (c: [number, number, number]) => `${c[0]} ${c[1]} ${c[2]}`;

	const rect = (x: number, y: number, w: number, h: number, color: [number, number, number]) => {
		content += `${rgb(color)} rg\n${x} ${y} ${w} ${h} re f\n`;
	};

	const stroke = (x1: number, y1: number, x2: number, y2: number) => {
		content += `${rgb(LINE)} RG\n0.7 w\n${x1} ${y1} m ${x2} ${y2} l S\n`;
	};

	const text = (value: string, x: number, y: number, size = 10, bold = false, color = INK) => {
		content += `${rgb(color)} rg\nBT /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${escapePdfText(safeText(value))}) Tj ET\n`;
	};

	// Header band
	rect(0, PAGE_HEIGHT - 72, PAGE_WIDTH, 72, TEAL);
	text('E-MEDICAL SEHORE', 48, PAGE_HEIGHT - 44, 20, true, WHITE);
	text('Pharmacy invoice  |  Sehore, Madhya Pradesh', 48, PAGE_HEIGHT - 62, 9, false, WHITE);

	// Order identity
	text('INVOICE', 48, 745, 14, true);
	text(invoice.orderNumber, 48, 726, 10, false, MUTED);
	const placedAt = new Date(invoice.createdAt);
	const dateLabel = Number.isNaN(placedAt.getTime())
		? String(invoice.createdAt)
		: placedAt.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	text(`Placed: ${dateLabel}`, 360, 745, 9, false, MUTED);
	text(`Status: ${invoice.status.replace(/_/g, ' ')}`, 360, 728, 9, false, MUTED);
	stroke(48, 708, PAGE_WIDTH - 48, 708);

	// Bill to
	text('BILL TO', 48, 686, 9, true, TEAL);
	let billY = 668;
	for (const line of wrap(invoice.customerName, 55).slice(0, 2)) {
		text(line, 48, billY, 10, true);
		billY -= 14;
	}
	for (const rawLine of invoice.addressLines.slice(0, 3)) {
		for (const line of wrap(safeText(rawLine), 62).slice(0, 2)) {
			text(line, 48, billY, 9, false, MUTED);
			billY -= 13;
		}
	}
	if (invoice.pickupToken) {
		text(`Order token: ${invoice.pickupToken}`, 48, billY, 9, true, TEAL);
	}

	// Items table
	const tableTop = 592;
	text('ITEM', 48, tableTop, 9, true, TEAL);
	text('QTY', 330, tableTop, 9, true, TEAL);
	text('RATE', 392, tableTop, 9, true, TEAL);
	text('AMOUNT', 478, tableTop, 9, true, TEAL);
	stroke(48, tableTop - 10, PAGE_WIDTH - 48, tableTop - 10);

	const maxRows = 12;
	let rowY = tableTop - 28;
	invoice.items.slice(0, maxRows).forEach((item) => {
		text(truncate(safeText(item.medicineName), 40), 48, rowY, 9);
		text(String(item.quantity), 330, rowY, 9);
		text(money(item.unitPrice), 380, rowY, 9);
		text(money(item.totalPrice), 470, rowY, 9, true);
		stroke(48, rowY - 8, PAGE_WIDTH - 48, rowY - 8);
		rowY -= 20;
	});
	if (invoice.items.length > maxRows) {
		text(`... and ${invoice.items.length - maxRows} more item(s) - see order details in the app`, 48, rowY, 8, false, MUTED);
	}

	// Totals (fixed position keeps the invoice on one page)
	const totalsX = 330;
	text('Subtotal', totalsX, 316, 10, false, MUTED);
	text(money(Number(invoice.totalMrp) - Number(invoice.totalDiscount)), 405, 316, 9);
	text('Discounts', totalsX, 298, 10, false, MUTED);
	text(`-${money(invoice.totalDiscount)}`, 440, 298, 9);
	if (Number(invoice.loyaltyCoinsDiscount) > 0) {
		text(`Coins redeemed (${invoice.loyaltyCoinsRedeemed ?? 0})`, totalsX, 280, 10, false, MUTED);
		text(`-${money(invoice.loyaltyCoinsDiscount)}`, 440, 280, 9);
	}
	text('Delivery', totalsX, 262, 10, false, MUTED);
	text(Number(invoice.deliveryFee) === 0 ? 'FREE' : money(invoice.deliveryFee), 445, 262, 9);
	stroke(totalsX, 248, PAGE_WIDTH - 48, 248);
	text('TOTAL', totalsX, 228, 12, true);
	text(money(invoice.grandTotal), 440, 228, 14, true, TEAL);

	// Payment and notes
	text(`Payment method: ${invoice.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Online (Razorpay)'}`, 48, 188, 9, false, MUTED);
	text(`Payment status: ${invoice.paymentStatus}`, 48, 172, 9, false, MUTED);
	if (invoice.prescriptionFilename) {
		text(`Verified slip: ${truncate(safeText(invoice.prescriptionFilename), 62)}`, 48, 152, 8, false, MUTED);
	}
	stroke(48, 90, PAGE_WIDTH - 48, 90);
	text('Thank you for choosing E-Medical Sehore. This is a computer-generated invoice.', 48, 72, 8, false, MUTED);
	text('Page 1 of 1', 500, 72, 8, false, MUTED);

	const contentLength = ENCODER.encode(content).length;
	const objects = [
		'<< /Type /Catalog /Pages 2 0 R >>',
		'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
		`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
			'/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
		`<< /Length ${contentLength} >>\nstream\n${content}endstream`
	];

	const chunks: Uint8Array[] = [];
	let offset = 0;
	const push = (value: string) => {
		const bytes = ENCODER.encode(value);
		chunks.push(bytes);
		offset += bytes.length;
	};

	push('%PDF-1.4\n');
	const objectOffsets: number[] = [];
	for (let i = 0; i < objects.length; i++) {
		objectOffsets.push(offset);
		push(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
	}

	const xrefOffset = offset;
	let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
	for (const objectOffset of objectOffsets) {
		xref += `${String(objectOffset).padStart(10, '0')} 00000 n \n`;
	}
	push(xref);
	push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

	const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
	const pdf = new Uint8Array(totalLength);
	let position = 0;
	for (const chunk of chunks) {
		pdf.set(chunk, position);
		position += chunk.length;
	}
	return pdf;
}
