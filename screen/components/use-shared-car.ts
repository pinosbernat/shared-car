'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AttemptId } from '../content/texts';
import { attempts } from '../lib/attempts';
import { startPostgres } from '../lib/engine';
import type { Sources } from '../lib/migrations';
import type { Viewer } from '../lib/people';
import { SharedCar, type Answer, type Views } from '../lib/shared-car';

export interface Screen {
	engine: 'starting' | 'ready' | 'broken';
	version: string;
	/** The database had to be started again. */
	restarted: boolean;
	who: Viewer;
	sql: string;
	attempt: AttemptId | null;
	/** Empty until something is sent. */
	answers: Answer[];
	/** What came of it for somebody else. */
	then: Answer | null;
	/** The rules that are out right now. */
	out: string[];
	views: Views | null;
	/** The fill-ups the last thing sent changed, for each of them. */
	touched: Record<Viewer, string[]>;
}

const attemptsOf = (who: Viewer) => attempts.filter((one) => one.who === who);
const attemptOf = (id: AttemptId | null) => attempts.find((one) => one.id === id);
const nobody = { ana: [], ben: [], cleo: [] };
const nothingSent = { answers: [], then: null, out: [] };
const first = attemptsOf('ben')[0]!;

/** The state of the page. The one of the car is in Postgres, and is read again after each thing. */
export function useSharedCar(sources: Sources) {
	const [screen, setScreen] = useState<Screen>({
		engine: 'starting',
		version: '',
		restarted: false,
		who: first.who,
		sql: first.sql,
		attempt: first.id,
		answers: [],
		then: null,
		out: [],
		views: null,
		touched: nobody,
	});
	const change = useCallback(
		(part: Partial<Screen> | ((now: Screen) => Partial<Screen>)) =>
			setScreen((now) => ({ ...now, ...(typeof part === 'function' ? part(now) : part) })),
		[],
	);

	const car = useRef<Promise<SharedCar> | null>(null);
	const line = useRef<Promise<void>>(Promise.resolve());

	const open = useCallback(
		() => (car.current = startPostgres().then((db) => SharedCar.open(db, sources))),
		[sources],
	);

	/** One thing at a time: there is a single connection. */
	const next = useCallback(
		(work: (car: SharedCar) => Promise<Partial<Screen>>) => {
			line.current = line.current.then(async () => {
				try {
					const now = await car.current!;
					const done = await work(now);
					const views = await now.views();
					change(({ views: before }) => ({ ...done, views, touched: differences(before, views) }));
				} catch {
					// Not a statement that failed, which is an answer, but the database itself.
					const views = await (await open()).views();
					change({
						views,
						...nothingSent,
						attempt: null,
						touched: nobody,
						restarted: true,
					});
				}
			});
			return line.current;
		},
		[change, open],
	);

	useEffect(() => {
		// In development React mounts twice, and one Postgres is enough.
		if (car.current) return;
		open()
			.then(async (now) => {
				change({ engine: 'ready', version: await now.version() });
				await next(async () => ({ answers: await now.attempt(first.who, first.sql) }));
			})
			.catch(() => change({ engine: 'broken' }));
	}, [change, next, open]);

	/** What it means for the others, for the attempts where that is the point. */
	const follow = async (now: SharedCar, id: AttemptId | null) => {
		const steps = attemptOf(id)?.then;
		return { then: (steps && (await now.whatFollows(steps))) ?? null };
	};

	return {
		screen,
		/** What somebody writes, or a button sends, goes on from where things are. */
		send: (who: Viewer, sql: string) =>
			next(async (now) => ({
				...nothingSent,
				who,
				sql,
				attempt: null,
				restarted: false,
				answers: await now.send(who, sql),
			})),
		/** Each attempt starts from the same log. */
		attempt: (id: AttemptId) =>
			next(async (now) => {
				const { who, sql, first } = attemptOf(id)!;
				const answers = await now.attempt(who, sql, first);
				return {
					...nothingSent,
					who,
					sql,
					attempt: id,
					restarted: false,
					answers,
					...(await follow(now, id)),
				};
			}),
		write: (sql: string) => change({ sql, attempt: null }),
		be: (who: Viewer) => {
			if (who === screen.who) return;
			const { id, sql } = attemptsOf(who)[0]!;
			const ready = { ...nothingSent, who, sql, attempt: id };
			change(ready);
			// Whoever comes next finds every rule in its place.
			if (screen.out.length > 0) {
				void next(async (now) => {
					await now.sendAgain();
					return ready;
				});
			}
		},
		takeOut: () =>
			next(async (now) => {
				const reasons = screen.answers.flatMap(({ reason }) =>
					reason?.without.length ? [reason] : [],
				);
				return {
					answers: await now.sendWithout(reasons),
					out: [...new Set([...screen.out, ...reasons.map(({ rule }) => rule.name)])],
					...(await follow(now, screen.attempt)),
				};
			}),
		putBack: () =>
			next(async (now) => ({
				answers: await now.sendAgain(),
				out: [],
				...(await follow(now, screen.attempt)),
			})),
		startOver: () =>
			next(async (now) => {
				await now.startOver();
				return { ...nothingSent, restarted: false };
			}),
	};
}

function differences(before: Views | null, after: Views): Record<Viewer, string[]> {
	const changed = (who: Viewer) => {
		if (!before) return [];
		const old = new Map(before[who].log.map((one) => [one.id, JSON.stringify(one)]));
		return after[who].log
			.filter((one) => old.get(one.id) !== JSON.stringify(one))
			.map(({ id }) => id);
	};
	return { ana: changed('ana'), ben: changed('ben'), cleo: changed('cleo') };
}
