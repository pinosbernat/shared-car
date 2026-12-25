import type { SqlFile } from './migrations';

/** One condition of a policy, and the lines of the file it is written on. */
export interface Condition {
	sql: string;
	lines: number[];
}

/** A piece of a migration that says yes or no. */
export interface Rule {
	name: string;
	kind: 'policy' | 'function' | 'grant';
	file: string;
	/** The line of the file it starts on. */
	line: number;
	text: string[];
	table?: string;
	command?: string;
	/** Which rows a policy lets you reach. */
	using: Condition[];
	/** What a row has to be once written. Without one, Postgres asks what `using` says. */
	check: Condition[];
}

export interface Trigger {
	name: string;
	table: string;
	calls: string;
	before: boolean;
}

export interface Rules {
	all: Rule[];
	triggers: Trigger[];
}

/** Finds the policies, functions, triggers and grants in the text of the migrations. */
export function readRules(files: SqlFile[]): Rules {
	const all: Rule[] = [];
	const triggers: Trigger[] = [];

	for (const file of files) {
		const lines = file.text.split('\n');
		for (let at = 0; at < lines.length; at++) {
			const start = /^(?:create (policy|function|trigger)|(grant|revoke)) /.exec(lines[at]!);
			if (!start) continue;

			const last = start[1] === 'function' ? /^\$\$;/ : /;\s*$/;
			let end = at;
			while (end < lines.length - 1 && !last.test(lines[end]!)) end++;
			const text = lines.slice(at, end + 1);
			const whole = text.join('\n');
			const rule = { file: file.name, line: at + 1, text, using: [], check: [] };

			if (start[1] === 'policy') {
				const [, name, table, command] =
					/^create policy (\w+) on public\.(\w+)\s+for (\w+)/.exec(whole) ?? [];
				const using = conditions(whole, 'using', at + 1);
				const check = conditions(whole, 'with check', at + 1);
				all.push({
					...rule,
					kind: 'policy',
					name: name!,
					table: table!,
					command: command!,
					using,
					check: check.length > 0 ? check : using,
				});
			} else if (start[1] === 'function') {
				all.push({ ...rule, kind: 'function', name: /public\.(\w+)/.exec(whole)![1]! });
			} else if (start[1] === 'trigger') {
				const [, name, when, table, calls] =
					/^create trigger (\w+)\s+(before|after)[\s\S]*? on public\.(\w+)[\s\S]*?execute function public\.(\w+)/.exec(
						whole,
					)!;
				triggers.push({ name: name!, table: table!, calls: calls!, before: when === 'before' });
			} else {
				all.push({ ...rule, kind: 'grant', name: start[2]! });
			}
			at = end;
		}
	}
	return { all, triggers };
}

/** `a and (b or c) and d` gives a, (b or c) and d, each with its lines. */
function conditions(policy: string, clause: string, firstLine: number): Condition[] {
	const opening = new RegExp(`\\b${clause} \\(`).exec(policy);
	if (!opening) return [];
	const start = opening.index + opening[0].length;

	const cuts: [from: number, to: number][] = [];
	let depth = 0;
	let from = start;
	let at = start;
	let either = false;
	for (; depth >= 0; at++) {
		if (policy[at] === '(') depth++;
		else if (policy[at] === ')') depth--;
		else if (depth === 0 && /^\sand\s/.test(policy.slice(at, at + 5))) {
			cuts.push([from, at]);
			from = at + 5;
		} else if (depth === 0 && /^\sor\s/.test(policy.slice(at, at + 4))) either = true;
	}
	cuts.push([from, at - 1]);

	return (either ? [[start, at - 1] as const] : cuts).map(([begin, end]) => {
		const raw = policy.slice(begin, end);
		const sql = raw.trim();
		const first = begin + raw.indexOf(sql);
		const line = (offset: number) => firstLine + policy.slice(0, offset).split('\n').length - 1;
		const lines = [];
		for (let n = line(first); n <= line(first + sql.length - 1); n++) lines.push(n);
		return { sql, lines };
	});
}
