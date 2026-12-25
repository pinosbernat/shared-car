'use client';

import { Fragment, useRef } from 'react';
import { texts, type AttemptId, type AttemptTexts } from '../content/texts';
import { askForTheRules, attempts } from '../lib/attempts';
import type { Sources } from '../lib/migrations';
import { viewers } from '../lib/people';
import { Law, Rows, Said, Verdict, verdictOf } from './answer';
import { Panel } from './panel';
import { useSharedCar } from './use-shared-car';

export function Page({ sources }: { sources: Sources }) {
	const { screen, send, write, be, attempt, takeOut, putBack, startOver } = useSharedCar(sources);
	const { engine, version, who, sql, answers, out, views } = screen;
	const { console: words } = texts;
	const answer = useRef<HTMLDivElement>(null);
	const link = views?.ana.links.at(-1)?.id;
	const ready = engine === 'ready';

	/** On a phone the answer is below what you have just touched, and it goes to the top. */
	const goToAnswer = () => {
		const { current } = answer;
		const narrow = !matchMedia('(min-width: 700px)').matches;
		current?.scrollIntoView({ block: narrow ? 'start' : 'nearest', behavior: 'smooth' });
	};

	return (
		<main className={who} data-engine={engine}>
			<header>
				<p className="todo">{texts.todo}</p>
				<h1>{texts.title}</h1>
				<p>{texts.intro}</p>
				<p className="engine" role="status">
					{ready ? texts.engine.running(version) : texts.engine[engine]}
				</p>
				<noscript>{texts.engine.noScript}</noscript>
			</header>

			<div className="people" id="people">
				{viewers.map((viewer) => (
					<Panel
						key={viewer}
						who={viewer}
						active={viewer === who}
						view={views?.[viewer] ?? null}
						touched={screen.touched[viewer]}
						result={
							answers.length > 0 && !screen.attempt
								? texts.verdicts[verdictOf(answers, out.length > 0)]
								: null
						}
						link={link}
						onChoose={() => be(viewer)}
						onSend={(statement) => void send(viewer, statement)}
					/>
				))}
			</div>

			<section className="attempts" aria-label={words.title[who]}>
				{[false, true].map((removed) => {
					const some = attempts.filter((one) => one.who === who && !!one.removed === removed);
					return (
						some.length > 0 && (
							<Fragment key={String(removed)}>
								<h2>{removed ? words.removed : words.title[who]}</h2>
								<ul>
									{some.map(({ id }) => (
										<li key={id}>
											<button
												type="button"
												aria-pressed={screen.attempt === id}
												disabled={!ready}
												data-attempt={id}
												onClick={() => void attempt(id).then(goToAnswer)}
											>
												{texts.attempts[id].title}
											</button>
										</li>
									))}
								</ul>
							</Fragment>
						)
					);
				})}
			</section>

			<div className="console">
				<form
					className="sql"
					onSubmit={(event) => {
						event.preventDefault();
						// The keyboard of a phone would cover the answer.
						(document.activeElement as HTMLElement | null)?.blur();
						void (screen.attempt ? attempt(screen.attempt) : send(who, sql)).then(goToAnswer);
					}}
				>
					<label htmlFor="sql">
						<b>{words.sql[who]}</b> <Before id={screen.attempt} />
					</label>
					<textarea
						id="sql"
						aria-label={words.editor}
						value={sql}
						spellCheck={false}
						autoCapitalize="off"
						autoCorrect="off"
						rows={Math.max(5, sql.split('\n').length + 1)}
						onChange={(event) => write(event.target.value)}
					/>
					<p className="actions">
						<button type="submit" className="send" disabled={!ready}>
							{words.run}
						</button>
						<button type="button" disabled={!ready} onClick={() => void startOver()}>
							{words.startOver}
						</button>
						<small>{words.hint}</small>
					</p>
				</form>

				<div className="answer" id="answer" ref={answer} aria-live="polite">
					{engine === 'starting' && (
						<div className="verdict">
							<p className="word">{texts.engine.starting}</p>
							<p>{texts.engine.download}</p>
						</div>
					)}
					{screen.restarted && <p>{texts.engine.stuck}</p>}
					{answers.length > 0 && (
						<>
							<Before id={screen.attempt} />
							<h2>{words.says}</h2>
							<Said answers={answers} />
							<Verdict
								answers={answers}
								attempt={screen.attempt}
								then={screen.then}
								out={out}
								onTakeOut={() => void takeOut()}
								onPutBack={() => void putBack()}
							/>
							<Rows answer={answers.at(-1)!} />
						</>
					)}
				</div>

				<div className="laws">
					{out.length > 0 && <p className="out">{texts.why.out(out.join(', '))}</p>}
					{answers.map(
						({ reason, count }, n) => reason && <Law key={n} reason={reason} count={count} />,
					)}
					{ready && (
						<button type="button" className="ask" onClick={() => void send(who, askForTheRules)}>
							{words.rules}
						</button>
					)}
				</div>
			</div>

			<footer>
				{texts.below.map(({ title, text }) => (
					<section key={title}>
						<h2>{title}</h2>
						{text.map((one) => (
							<p key={one}>{one}</p>
						))}
					</section>
				))}
				<section className="files">
					<h2>{texts.files.title}</h2>
					<p>
						{texts.files.text} <a href={texts.files.code.href}>{texts.files.code.text}</a>
					</p>
					{sources.migrations.map(({ name, text }) => (
						<details key={name}>
							<summary>
								{name} <small>{texts.files.lines(text.trimEnd().split('\n').length)}</small>
							</summary>
							<pre>{text}</pre>
						</details>
					))}
				</section>
			</footer>
		</main>
	);
}

/** What the others did before this attempt. */
function Before({ id }: { id: AttemptId | null }) {
	const about: AttemptTexts | null = id && texts.attempts[id];
	if (!about?.first) return null;
	return (
		<span className="first">
			{texts.console.first} {about.first}
		</span>
	);
}
