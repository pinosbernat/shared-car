import type { PGlite } from '@electric-sql/pglite';
import { Connection, type Row } from './connection';
import type { Sources } from './migrations';
import { accounts, story, viewers, type Step, type Viewer, type Who } from './people';
import { readRules } from './rules';
import { firstWord, split } from './statements';
import { size, WhichRule, type Reason } from './which-rule';

export interface Answer {
	/** As psql prints it: `UPDATE 1`, or the error. */
	said: string;
	context?: string;
	failed: boolean;
	/** It is this page that does not allow it: see console.sql. */
	stopped?: boolean;
	/** There is no permission for it, and that is not something the migrations say. */
	forbidden?: boolean;
	count: number;
	rows: Row[];
	/** What came out, when it is a select or has a `returning`. */
	columns: string[];
	reason?: Reason;
}

export interface FillUp {
	id: string;
	day: string;
	km: number;
	liters: number;
	euros: number;
	station: string | null;
	/** It was at a station that this person has no right to see. */
	stationHidden: boolean;
	author: string;
	deleted: boolean;
}

/** What one person gets when they ask for everything. */
export interface View {
	golf: { deleted: boolean; owner: string } | null;
	log: FillUp[];
	others: { name: string; fillups: number }[];
	people: { id: string; name: string; role: string | null; isMember: boolean }[];
	links: { id: string; used: boolean; until: string }[];
}
export type Views = Record<Viewer, View>;

interface PostgresError extends Error {
	where?: string;
	code?: string;
}

/** What Supabase's API would let through. */
const WORDS = ['select', 'insert', 'update', 'delete', 'merge', 'with', 'values', 'explain'];

/**
 * A Postgres in this tab with the migrations of the repository, and the three people using it.
 *
 * Everything happens in one transaction that never ends, so any moment can be gone back to with a
 * savepoint, `alter table` included. The tests of the repository do the same.
 */
export class SharedCar {
	private readonly connection: Connection;
	private readonly whichRule: WhichRule;
	/** What was last sent, to try it again without the rule that stopped it. */
	private last: { who: Who; sql: string; first: Step[] } | null = null;
	/** The rules that are out right now, as the statements that took them out. */
	private out: string[] = [];

	private constructor(connection: Connection, whichRule: WhichRule) {
		this.connection = connection;
		this.whichRule = whichRule;
	}

	static async open(db: PGlite, sources: Sources): Promise<SharedCar> {
		const connection = new Connection(db);
		await connection.exec(sources.stub);
		await connection.exec(...sources.migrations.map((one) => one.text), sources.console);

		await connection.exec('begin', accounts);
		for (const { who, sql } of story) await connection.as(who, sql);
		await connection.exec('savepoint beginning; savepoint before');
		return new SharedCar(connection, new WhichRule(connection, readRules(sources.migrations)));
	}

	async version(): Promise<string> {
		const sql = `select split_part(version(), ' ', 2) as v`;
		return String((await this.connection.rehearse(null, sql, { as: 'server' }))?.rows[0]?.['v']);
	}

	async startOver(): Promise<void> {
		await this.prepare([]);
		this.last = null;
		this.out = [];
	}

	/** Sends what someone wrote, one statement after another until one fails. */
	async send(who: Who, sql: string): Promise<Answer[]> {
		// Whatever was done without a rule is undone: from here on the rules are the ones in the files.
		if (this.out.length > 0) await this.goBack([]);
		await this.connection.exec('release savepoint before; savepoint before');
		this.last = { who, sql, first: [] };
		this.out = [];
		return this.run(who, sql);
	}

	/** The same from the beginning, with what the others did first. */
	async attempt(who: Who, sql: string, first: Step[] = []): Promise<Answer[]> {
		this.last = { who, sql, first };
		this.out = [];
		await this.prepare(first);
		const answers = await this.run(who, sql);
		if (first.length === 0 || !answers.at(-1)?.failed) return answers;

		const reason = await this.whatActedBefore(who, sql, first);
		await this.prepare(first);
		return reason ? [...answers.slice(0, -1), { ...answers.at(-1)!, reason }] : answers;
	}

	/** The rule may have done its part before this was sent. If so, without it this gets through. */
	private async whatActedBefore(who: Who, sql: string, first: Step[]): Promise<Reason | undefined> {
		for (const trigger of this.whichRule.triggersOf(first.map((step) => step.sql))) {
			const reason = this.whichRule.earlier(trigger);
			if (!reason) continue;
			try {
				await this.prepare(first, reason.without);
				if (!(await this.run(who, sql, false)).at(-1)?.failed) return reason;
			} catch {
				// Without this one, what the others did first does not even go in.
			}
		}
		return undefined;
	}

	/** The same again, with the rules that stopped it taken out. If another one stops it, that one too. */
	async sendWithout(reasons: Reason[]): Promise<Answer[]> {
		if (!this.last) return [];
		this.out.push(...reasons.flatMap((reason) => reason.without));
		await this.goBack(this.out);
		return this.run(this.last.who, this.last.sql);
	}

	/** The rules back in, and the same again. */
	async sendAgain(): Promise<Answer[]> {
		if (!this.last) return [];
		const { who, sql, first } = this.last;
		return first.length > 0 ? this.attempt(who, sql, first) : this.send(who, sql);
	}

	/** What would come of it for the others. It is undone, so it leaves nothing on the panels. */
	async whatFollows(steps: Step[]): Promise<Answer | undefined> {
		await this.connection.exec('savepoint following');
		let answer: Answer | undefined;
		for (const { who, sql } of steps) [answer] = await this.run(who, sql, false);
		await this.connection.exec('rollback to savepoint following; release savepoint following');
		return answer;
	}

	async views(): Promise<Views> {
		const views = {} as Views;
		for (const viewer of viewers) views[viewer] = await this.view(viewer);
		return views;
	}

	/** Back to the beginning, with some rules out, and what the others did. */
	private async prepare(first: Step[], out: string[] = []): Promise<void> {
		await this.connection.exec('rollback to savepoint beginning', ...out);
		for (const { who, sql } of first) await this.connection.as(who, sql);
		await this.connection.exec('savepoint before');
	}

	/** Back to just before the last thing sent. */
	private async goBack(out: string[]): Promise<void> {
		if (this.last && this.last.first.length > 0) await this.prepare(this.last.first, out);
		else await this.connection.exec('rollback to savepoint before', ...out);
	}

	private async run(who: Who, sql: string, explain = true): Promise<Answer[]> {
		const answers: Answer[] = [];
		for (const statement of split(sql)) {
			const answer = await this.answer(who, statement, explain);
			answers.push(answer);
			if (answer.failed) break;
		}
		return answers;
	}

	private async answer(who: Who, sql: string, explain: boolean): Promise<Answer> {
		const nothing = { failed: true, count: 0, rows: [], columns: [] };
		if (!WORDS.includes(firstWord(sql))) {
			return { ...nothing, stopped: true, said: firstWord(sql).toUpperCase() };
		}
		// A trigger works before the row is written, so this has to look first.
		const changed = explain ? await this.whichRule.changed(who, sql) : undefined;
		try {
			const results = await this.connection.as(who, sql);
			const count = size(results);
			const reason = explain
				? ((await this.whichRule.unseen(who, sql, count)) ??
					changed ??
					(await this.whichRule.silent(who, sql, results.rows)) ??
					(count > 0 ? this.whichRule.accepted(sql) : undefined))
				: undefined;
			return {
				said: tag(sql, count),
				failed: false,
				count,
				rows: results.rows,
				columns: results.fields.map((field) => field.name),
				...(reason && { reason }),
			};
		} catch (error) {
			const { message, where, code } = error as PostgresError;
			const context = where?.split('\n')[0];
			const reason = explain ? await this.whichRule.refused(who, sql, message, context) : undefined;
			return {
				...nothing,
				said: message,
				// See console.sql.
				...(/ (set_config|pg_settings)$/.test(message) && { stopped: true }),
				...(context && { context }),
				...(reason ? { reason } : code === '42501' && { forbidden: true }),
			};
		}
	}

	private async view(who: Viewer): Promise<View> {
		const ask = async <T>(sql: string) => (await this.connection.as(who, sql)).rows as T[];

		const cars = await ask<{ id: string; name: string; deleted: boolean; owner: string }>(
			`select id, name, "deletedAt" is not null as deleted, "userId" as owner
			from public.vehicles order by "createdAt", id`,
		);
		const fillups = await ask<FillUp & { car: string }>(
			`select f.id, f."vehicleId" as car, left(f."dateTimeIso", 10) as day, f."odometerKm" as km,
				f.liters, f."amountOrig" as euros, s.name as station,
				f."stationId" is not null and s.id is null as "stationHidden", f."userId" as author,
				f."deletedAt" is not null as deleted
			from public.fillups f left join public.stations s on s.id = f."stationId"
			order by f."dateTimeIso" desc, f.id desc`,
		);
		return {
			golf: cars.find((car) => car.id === 'golf') ?? null,
			log: fillups.filter((one) => one.car === 'golf'),
			others: cars
				.filter((car) => car.id !== 'golf' && !car.deleted)
				.map(({ id, name }) => ({ name, fillups: fillups.filter((one) => one.car === id).length })),
			people: await ask(
				`select "userId" as id, name, role, "isMember" from public.people_in_car('golf')
				order by role desc, name`,
			),
			links: await ask(
				`select id, "usedAt" is not null as used,
					to_char(to_timestamp("expiresAt" / 1000.0) at time zone 'UTC', 'FMDD Mon YYYY') as until
				from public.vehicle_invites where "vehicleId" = 'golf' and id <> 'for-ben'
				order by "createdAt"`,
			),
		};
	}
}

/** What psql would print: `UPDATE 1`. */
function tag(sql: string, count: number): string {
	const word = firstWord(sql).toUpperCase();
	if (word === 'EXPLAIN') return word;
	if (word === 'INSERT') return `INSERT 0 ${count}`;
	return `${['UPDATE', 'DELETE', 'MERGE'].includes(word) ? word : 'SELECT'} ${count}`;
}
