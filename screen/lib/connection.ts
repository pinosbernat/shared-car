import type { PGlite, Results } from '@electric-sql/pglite';
import { people, type Who } from './people';

export type Row = Record<string, unknown>;

/** The one connection there is, and who is using it. */
export class Connection {
	private readonly db: PGlite;

	constructor(db: PGlite) {
		this.db = db;
	}

	async exec(...statements: string[]): Promise<void> {
		for (const sql of statements) await this.db.exec(sql);
	}

	/** As Supabase would run it: the role of anyone with a session, and their id in the token. */
	async as(who: Who, sql: string): Promise<Results<Row>> {
		await this.db.exec('savepoint attempt');
		try {
			await this.signIn(who);
			await this.db.exec('set local role authenticated');
			const results = await this.db.query<Row>(sql);
			await this.db.exec('reset role; release savepoint attempt');
			return results;
		} catch (error) {
			await this.db.exec('rollback to savepoint attempt; release savepoint attempt');
			throw error;
		}
	}

	/**
	 * What would happen, and then it is undone. As the server there are no policies in the way.
	 * `changes` go first: a trigger off, a function without one of its lines.
	 */
	async rehearse(
		who: Who | null,
		sql: string,
		{ as, changes = [] }: { as: 'server' | 'person'; changes?: string[] },
	): Promise<Results<Row> | undefined> {
		await this.db.exec('savepoint rehearsal');
		try {
			await this.exec(...changes);
			if (who && as === 'person') return await this.as(who, sql);
			if (who) await this.signIn(who);
			return await this.db.query<Row>(sql);
		} catch {
			return undefined;
		} finally {
			await this.db.exec('rollback to savepoint rehearsal; release savepoint rehearsal');
		}
	}

	private async signIn(who: Who): Promise<void> {
		const token = JSON.stringify({ sub: people[who].id, role: 'authenticated' });
		await this.db.query(`select set_config('request.jwt.claims', $1, true)`, [token]);
	}
}
