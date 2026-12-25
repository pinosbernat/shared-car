import type { CSSProperties } from 'react';
import { texts, type AttemptId, type AttemptTexts } from '../content/texts';
import { date } from '../lib/log';
import { nameOf } from '../lib/people';
import type { Answer } from '../lib/shared-car';
import type { Reason } from '../lib/which-rule';

type Verdict = keyof typeof texts.verdicts;

export function verdictOf(answers: Answer[], out: boolean): Verdict {
	const last = answers.at(-1)!;
	const how = last.reason?.how;
	if (last.stopped) return 'stopped';
	if (last.failed) {
		if (!last.reason && !last.forbidden) return 'error';
		return out ? 'stillRefused' : 'refused';
	}
	if (out) return 'without';
	if (how === 'unseen') return last.count === 0 ? 'unseen' : 'some';
	if (how === 'rewritten' || how === 'skipped' || how === 'silent') return how;
	if (how === 'accepted') return 'allowed';
	return last.count === 0 ? 'none' : 'done';
}

const MOST = 20;

/** What Postgres says, word for word. */
export function Said({ answers }: { answers: Answer[] }) {
	return (
		<div className="said">
			{answers.map(({ said, context, failed, stopped }, n) => (
				<p key={n} data-failed={failed}>
					{failed && !stopped ? `ERROR:  ${said}` : said}
					{context && <small>CONTEXT: {context}</small>}
				</p>
			))}
		</div>
	);
}

/** The rows, when there are any to show. */
export function Rows({ answer: { rows, columns } }: { answer: Answer }) {
	if (columns.length === 0 || rows.length === 0) return null;
	return (
		<div className="table" tabIndex={0}>
			<table>
				<thead>
					<tr>
						{columns.map((column) => (
							<th key={column}>{column}</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.slice(0, MOST).map((row, n) => (
						<tr key={n}>
							{columns.map((column) => (
								<td key={column}>{show(row[column])}</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
			{rows.length > MOST && <p>{texts.console.more(rows.length - MOST)}</p>}
		</div>
	);
}

function show(value: unknown): string {
	if (value === null || value === undefined) return '';
	if (value instanceof Date) return value.toISOString();
	return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

interface Props {
	answers: Answer[];
	attempt: AttemptId | null;
	then: Answer | null;
	out: string[];
	onTakeOut: () => void;
	onPutBack: () => void;
}

/** The same in one word, and why. */
export function Verdict({ answers, attempt, then, out, onTakeOut, onPutBack }: Props) {
	const { verdicts, why } = texts;
	const verdict = verdictOf(answers, out.length > 0);
	const last = answers.at(-1)!;
	const about: AttemptTexts | null = attempt && texts.attempts[attempt];
	const removable = answers.filter(({ reason }) => reason?.without.length).length;

	return (
		<div className="verdict" data-verdict={verdict}>
			<p className="word">
				{verdicts[verdict]}
				{verdict === 'allowed' && about?.allowed && <span>, {about.allowed}</span>}
			</p>
			<p>
				{explained(verdict, last, about)}
				{verdict === 'without' && !about?.without && (
					<a className="up" href="#people">
						{why.look}
					</a>
				)}
			</p>
			{then && (
				<div className="then">
					<p>{about?.then}</p>
					<Said answers={[then]} />
					{then.rows.map((row, n) => (
						<p key={n} className="said">
							{Object.values(row).map(show).join('  ')}
						</p>
					))}
				</div>
			)}
			{(out.length > 0 || removable > 0) && (
				<p className="actions">
					{removable > 0 && (
						<button type="button" onClick={onTakeOut}>
							{out.length > 0 ? why.withoutToo : removable > 1 ? why.withoutMany : why.without}
						</button>
					)}
					{out.length > 0 && (
						<button type="button" onClick={onPutBack}>
							{why.back}
						</button>
					)}
				</p>
			)}
		</div>
	);
}

function explained(verdict: Verdict, last: Answer, about: AttemptTexts | null): string {
	const { why } = texts;
	if (verdict === 'without') return about?.without ?? why.damage;
	if (verdict === 'stillRefused') return why.another;
	if (verdict === 'stopped' || verdict === 'error' || verdict === 'none') return why[verdict];
	if (last.forbidden) return why.forbidden;
	return about?.why ?? why.plain[verdict];
}

/** The rule itself, from the file it is in, with the lines that decided. */
export function Law({ reason, count }: { reason: Reason; count: number }) {
	const { why } = texts;
	const { rule, lines, how, otherwise, changed } = reason;

	return (
		<figure className="law" data-rule={rule.name} data-how={how}>
			<figcaption>
				<b>{why.title[how]}</b> {why.line(rule.file, lines[0] ?? rule.line)}
			</figcaption>
			<ol>
				{excerpt(reason).map((n) => {
					const text = rule.text[n]!;
					const indent = /^\t*/.exec(text)![0].length;
					return (
						<li
							key={n}
							value={rule.line + n}
							data-lit={lines.includes(rule.line + n)}
							style={{ '--in': indent } as CSSProperties}
						>
							<code>{text.trim()}</code>
						</li>
					);
				})}
			</ol>
			{otherwise !== undefined && <p>{why.unseenCount(count, otherwise)}</p>}
			{how === 'closed' && <p>{why.grant}</p>}
			{changed?.map(({ column, sent, kept }) => {
				const [from, to] = [readable(column, sent), readable(column, kept)];
				return from === to ? null : <p key={column}>{why.changed(column, from, to)}</p>;
			})}
		</figure>
	);
}

function readable(column: string, value: string): string {
	// The last date JavaScript can write is 8.64e15.
	if (column.endsWith('At') && /^\d{1,15}$/.test(value)) return date(value);
	return /^[0-9a-f-]{36}$/.test(value) ? nameOf(value) : value;
}

/** A policy goes whole. Of a function, its name and the lines that decided, with the one that closes. */
function excerpt({ rule, lines }: Reason): number[] {
	const all = rule.text.map((_, n) => n);
	if (rule.kind !== 'function' || lines.length === 0) return all;
	const lit = lines.map((line) => line - rule.line);
	const [from, to] = [Math.min(...lit), Math.max(...lit)];
	return all.filter(
		(n) => n === 0 || (n >= from && n <= to) || (n === to + 1 && rule.text[n]!.includes('end if')),
	);
}
