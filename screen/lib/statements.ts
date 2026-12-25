/** Splits what someone typed into statements. A semicolon inside quotes or a comment is not an end. */
export function split(sql: string): string[] {
	const statements: string[] = [];
	const pieces =
		/'(?:[^']|'')*'|"(?:[^"]|"")*"|\$(\w*)\$[\s\S]*?\$\1\$|--[^\n]*|\/\*[\s\S]*?\*\/|;|[^;'"$\-/]+|[\s\S]/g;
	let current = '';
	for (const [piece] of sql.matchAll(pieces)) {
		if (piece === ';') {
			statements.push(current);
			current = '';
		} else {
			current += piece;
		}
	}
	statements.push(current);
	return statements.map((one) => one.trim()).filter((one) => bare(one) !== '');
}

/** The statement without comments or the contents of strings, to look at its shape. */
function bare(sql: string): string {
	return sql
		.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ' ')
		.replace(/'(?:[^']|'')*'/g, "''")
		.trim();
}

export const firstWord = (sql: string) => (/^\(*\s*(\w+)/.exec(bare(sql))?.[1] ?? '').toLowerCase();

export type Command = 'select' | 'insert' | 'update' | 'delete';

export interface Shape {
	command: Command;
	/** The table it is aimed at, when it is one of ours. */
	table: string | null;
	upsert: boolean;
	returning: boolean;
}

/** What a statement does and to which table. Enough to look up a policy; Postgres does the rest. */
export function shape(sql: string): Shape {
	const text = bare(sql);
	const write =
		/\b(insert)\s+into\s+(?:only\s+)?(?:"?public"?\.)?"?(\w+)/i.exec(text) ??
		/\b(update)\s+(?:only\s+)?(?:"?public"?\.)?"?(\w+)"?\s+(?:as\s+)?(?:\w+\s+)?set\b/i.exec(
			text,
		) ??
		/\b(delete)\s+from\s+(?:only\s+)?(?:"?public"?\.)?"?(\w+)/i.exec(text);
	const merge =
		/^merge\s+into\s+(?:"?public"?\.)?"?(\w+)[\s\S]*?\bthen\s+(insert|update|delete)\b/i.exec(text);
	const read = /\bfrom\s+(?:only\s+)?(?:"?public"?\.)?"?(\w+)/i.exec(text);

	return {
		command: (merge?.[2] ?? write?.[1] ?? 'select').toLowerCase() as Command,
		table: merge?.[1] ?? write?.[2] ?? read?.[1] ?? null,
		upsert: /\bon\s+conflict\b[\s\S]*\bdo\s+update\b/i.test(text),
		returning: /\breturning\b/i.test(text),
	};
}
