import { Connection, type Row } from './connection';
import type { Who } from './people';
import type { Rule, Rules, Trigger } from './rules';
import { firstWord, shape } from './statements';

/** The rule that decided an answer. */
export interface Reason {
	/**
	 * `refused`: a function raised an error or a policy did not accept the row.
	 * `closed`: there is no grant to do that at all.
	 * `unseen`: a policy left rows out, which is not an error.
	 * `rewritten`: a trigger changed what was sent.
	 * `skipped`: a trigger left the row as it was, without an error.
	 * `earlier`: a trigger had done its part before this was sent.
	 * `silent`: a function does not tell this person.
	 * `accepted`: nothing got in the way, and this is the policy that looked.
	 */
	how:
		'refused' | 'closed' | 'unseen' | 'rewritten' | 'skipped' | 'earlier' | 'silent' | 'accepted';
	rule: Rule;
	/** The lines of the file that decided. */
	lines: number[];
	/** What it takes to do without it. */
	without: string[];
	/** How many rows there would have been without the policies. */
	otherwise?: number;
	/** The columns a trigger changed: what was sent and what stayed. */
	changed?: { column: string; sent: string; kept: string }[];
}

/**
 * Finds out which rule it was. There is no list of what should happen. The error says which function
 * raised it and on which line; for the rest, the statement runs again with something taken away and is
 * undone, to see what that rule made different.
 */
export class WhichRule {
	private readonly connection: Connection;
	private readonly rules: Rules;

	constructor(connection: Connection, rules: Rules) {
		this.connection = connection;
		this.rules = rules;
	}

	async refused(who: Who, sql: string, message: string, context = ''): Promise<Reason | undefined> {
		const raised = /PL\/pgSQL function (?:public\.)?(\w+)\(.*?\) line (\d+) at RAISE/.exec(context);
		if (raised) return this.whoRaised(raised[1]!, Number(raised[2]), sql);

		const closed = /permission denied for (?:table|function) (\w+)/.exec(message);
		if (closed) return this.whatClosed(closed[1]!, sql);

		const violated = /row-level security policy.* for table "(\w+)"/.exec(message);
		if (violated) return this.whichPolicy(violated[1]!, who, sql, message);
		return undefined;
	}

	/** A policy that leaves rows out says nothing, so count with it and without it. */
	async unseen(who: Who, sql: string, count: number): Promise<Reason | undefined> {
		const { command, table } = shape(sql);
		const rule = this.policyFor(table, command);
		if (!rule || command === 'insert' || this.functionIn(sql)) return undefined;

		const all =
			(await this.connection.rehearse(who, sql, { as: 'server' })) ??
			(await this.connection.rehearse(who, sql, {
				as: 'server',
				changes: [`alter table public.${table} disable trigger user`],
			}));
		const otherwise = all ? size(all) : 0;
		if (otherwise <= count) return undefined;
		return {
			...this.policy('unseen', rule, linesOf(rule.using)),
			otherwise,
		};
	}

	/**
	 * Compares the row, or its absence, with no triggers at all and then with each of them off. It was
	 * the one that, when it is missing, lets through what was sent.
	 */
	async changed(who: Who, sql: string): Promise<Reason | undefined> {
		const { command, table, returning } = shape(sql);
		if (command === 'select' || returning || firstWord(sql) === 'merge') return undefined;

		const rows = async (...changes: string[]) =>
			(await this.connection.rehearse(who, `${sql}\nreturning *`, { as: 'server', changes }))?.rows;
		const kept = await rows();
		const sent = await rows(`alter table public.${table} disable trigger user`);
		if (!kept || !sent?.length) return undefined;

		for (const trigger of this.rules.triggers) {
			const rule = this.functionNamed(trigger.calls);
			if (trigger.table !== table || !trigger.before || !rule) continue;
			const without = [off(trigger)];
			const now = await rows(...without);
			if (!now?.length) continue;

			if (kept.length === 0) {
				const last = rule.text.findIndex((line) => line.includes('return null;'));
				return { how: 'skipped', rule, lines: fromTheIf(rule, last), without };
			}
			const changed = differences(sql, sent[0]!, kept[0]!).filter(
				({ column, sent: value }) => String(now[0]![column]) === value,
			);
			if (changed.length > 0) {
				return {
					how: 'rewritten',
					rule,
					lines: assignments(rule, command, changed),
					without,
					changed,
				};
			}
		}
		return undefined;
	}

	/**
	 * For a question to one of the functions: takes out its conditions about who asks, one at a time,
	 * and sees whether the answer changes.
	 */
	async silent(who: Who, sql: string, rows: Row[]): Promise<Reason | undefined> {
		const rule = this.functionIn(sql);
		if (!rule || shape(sql).command !== 'select') return undefined;

		for (const [n, line] of rule.text.entries()) {
			if (!/^\s*(and|where) public\.(is_member|is_owner)\(\w+\)$/.test(line)) continue;
			const open = line.trimStart().startsWith('and') ? [] : ['where true'];
			const without = [rewrite(rule, n, open)];
			const told = await this.connection.rehearse(who, sql, { as: 'person', changes: without });
			if (told && JSON.stringify(told.rows) !== JSON.stringify(rows)) {
				return { how: 'silent', rule, lines: [rule.line + n], without };
			}
		}
		return undefined;
	}

	accepted(sql: string): Reason | undefined {
		const { command, table } = shape(sql);
		const rule = command === 'select' ? undefined : this.policyFor(table, command);
		return rule && { how: 'accepted', rule, lines: linesOf(rule.check), without: [] };
	}

	/** Triggers of the tables these statements write in: the ones that could have acted. */
	triggersOf(statements: string[]): Trigger[] {
		const tables = statements.map((sql) => shape(sql).table);
		return this.rules.triggers.filter((one) => tables.includes(one.table));
	}

	earlier(trigger: Trigger): Reason | undefined {
		const rule = this.functionNamed(trigger.calls);
		if (!rule) return undefined;
		const [first, last] = [rule.text.indexOf('begin'), rule.text.indexOf('end;')];
		const lines = rule.text.flatMap((line, n) =>
			n > first && n < last && !line.includes('return') ? [rule.line + n] : [],
		);
		return { how: 'earlier', rule, lines, without: [off(trigger)] };
	}

	private whoRaised(name: string, line: number, sql: string): Reason | undefined {
		const rule = this.functionNamed(name);
		if (!rule) return undefined;
		// Postgres counts from the line with the `$$`.
		const index = rule.text.findIndex((one) => one.includes('$$')) + line - 1;
		const trigger = this.rules.triggers.find(
			(one) => one.calls === name && one.table === shape(sql).table,
		);
		return {
			how: 'refused',
			rule,
			lines: fromTheIf(rule, index),
			without: [trigger ? off(trigger) : rewrite(rule, index)],
		};
	}

	private whatClosed(thing: string, sql: string): Reason | undefined {
		const mentions = (line: string) => line.includes(`public.${thing}`);
		const grants = this.rules.all.filter((one) => one.kind === 'grant' && one.text.some(mentions));
		const rule =
			grants.find((one) => /^grant.* to authenticated/s.test(one.text.join('\n'))) ?? grants[0];
		if (!rule) return undefined;
		const { command, table } = shape(sql);
		return {
			how: 'closed',
			rule,
			lines: rule.text.flatMap((line, n) => (mentions(line) ? [rule.line + n] : [])),
			without:
				table === thing
					? [
							`grant ${command} on public.${thing} to authenticated`,
							`alter table public.${thing} disable row level security`,
						]
					: [],
		};
	}

	/** The error only names the table, so ask for each condition over the rows that would be left. */
	private async whichPolicy(
		table: string,
		who: Who,
		sql: string,
		message: string,
	): Promise<Reason | undefined> {
		const { command, upsert, returning } = shape(sql);
		const candidates = [
			this.policyFor(table, command),
			...(upsert ? [this.policyFor(table, 'update')] : []),
		].filter((one) => one !== undefined);
		const last = candidates.at(-1);
		if (!last) return undefined;
		// An upsert or a merge says so when it is the row that was there that is out of reach.
		if (message.includes('USING expression')) {
			return this.policy('refused', last, linesOf(last.using));
		}
		for (const rule of returning ? [] : candidates) {
			const questions = rule.check.map((one, n) => `(${one.sql}) as c${n}`).join(', ');
			const asked = `${sql}\nreturning ${questions}`;
			const answered = await this.connection.rehearse(who, asked, { as: 'server' });
			const failed = rule.check.filter((_, n) =>
				answered?.rows.some((row) => row[`c${n}`] === false),
			);
			if (failed.length > 0) return this.policy('refused', rule, linesOf(failed));
		}
		return this.policy('refused', last, linesOf(last.check));
	}

	private policy(how: Reason['how'], rule: Rule, lines: number[]): Reason {
		return {
			how,
			rule,
			lines,
			without: [`alter table public.${rule.table} disable row level security`],
		};
	}

	private policyFor(table: string | null, command: string): Rule | undefined {
		return this.rules.all.find((one) => one.table === table && one.command === command);
	}

	private functionNamed(name: string): Rule | undefined {
		return this.rules.all.find((one) => one.kind === 'function' && one.name === name);
	}

	/** The function of the migrations a statement calls, if it calls one. */
	private functionIn(sql: string): Rule | undefined {
		return this.rules.all.find(
			(one) => one.kind === 'function' && new RegExp(`\\b${one.name}\\s*\\(`).test(sql),
		);
	}
}

export const size = ({ rows, affectedRows = 0 }: { rows: Row[]; affectedRows?: number }) =>
	Math.max(rows.length, affectedRows);

const linesOf = (conditions: { lines: number[] }[]) => conditions.flatMap((one) => one.lines);

const off = ({ table, name }: Trigger) => `alter table public.${table} disable trigger ${name}`;

/** The same function with one line changed, or without it. */
const rewrite = ({ text }: Rule, line: number, instead: string[] = []) =>
	[...text.slice(0, line), ...instead, ...text.slice(line + 1)]
		.join('\n')
		.replace(/^create/, 'create or replace');

/** The columns that were sent and did not stay as they were sent. */
function differences(sql: string, sent: Row, kept: Row) {
	return Object.keys(kept).flatMap((column) => {
		const one = { column, sent: String(sent[column]), kept: String(kept[column]) };
		return one.sent !== one.kept && new RegExp(`\\b${column}\\b`).test(sql) ? [one] : [];
	});
}

/** Where a trigger gives those columns their value. */
function assignments({ text, line }: Rule, command: string, changed: { column: string }[]) {
	const isStart = (one: string) =>
		changed.some(({ column }) => new RegExp(`new\\."?${column}"? :=`).test(one)) &&
		// Some have one line for new rows and another for the ones that were there.
		!(command === 'update' && /coalesce|:= 1;/.test(one)) &&
		!(command === 'insert' && one.includes('old.'));
	return text.flatMap((one, n) => {
		if (!isStart(one)) return [];
		const end = text.findIndex((next, m) => m >= n && next.trimEnd().endsWith(';'));
		return text.slice(n, end + 1).map((_, m) => line + n + m);
	});
}

/** From the line that decides back to its `if`, and to the query before it when it says `not found`. */
function fromTheIf({ text, line }: Rule, decides: number): number[] {
	let first = decides;
	while (first > 0 && !/^\s*if /.test(text[first]!)) first--;
	if (text[first]!.includes('if not found')) {
		const starts = (one = '') => one.trim() === '' || /;\s*$|^\s*--/.test(one);
		do first--;
		while (first > 0 && (text[first]!.trim() === '' || !starts(text[first - 1])));
	}
	return text.flatMap((one, n) =>
		n >= first && n <= decides && one.trim() !== '' ? [line + n] : [],
	);
}
