import type { FillUp } from './shared-car';

/** Litres per 100 km from the first full tank to the last, as the app works it out. */
export function consumption(log: FillUp[]): number | null {
	const tanks = log.filter((one) => !one.deleted).sort((a, b) => a.km - b.km);
	const first = tanks[0];
	const last = tanks.at(-1);
	if (!first || !last || last.km <= first.km) return null;
	const liters = tanks.slice(1).reduce((sum, one) => sum + one.liters, 0);
	return (liters / (last.km - first.km)) * 100;
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `2026-12-16` as `16 Dec`. */
export const day = (iso: string) =>
	`${Number(iso.slice(8, 10))} ${months[Number(iso.slice(5, 7)) - 1] ?? ''}`;

export const thousands = (value: number) =>
	Number.isFinite(value)
		? value.toLocaleString('en-US', { maximumFractionDigits: 0 })
		: String(value);

export const oneDecimal = (value: number) =>
	Number.isFinite(value) ? value.toFixed(1) : String(value);

/** Epoch milliseconds as `25 Dec 2026`. */
export function date(milliseconds: string): string {
	const iso = new Date(Number(milliseconds)).toISOString();
	return `${day(iso)} ${iso.slice(0, 4)}`;
}
