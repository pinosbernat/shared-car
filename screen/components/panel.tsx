import { useState } from 'react';
import { texts } from '../content/texts';
import { consumption, day, oneDecimal, thousands } from '../lib/log';
import { moves } from '../lib/moves';
import { nameOf, type Viewer } from '../lib/people';
import type { FillUp, View } from '../lib/shared-car';

interface Props {
	who: Viewer;
	active: boolean;
	view: View | null;
	touched: string[];
	/** What came of the last button, in a word. On a phone the whole answer is further down. */
	result: string | null;
	/** The link Ana has made, if there is one: she sends it to whoever she wants. */
	link: string | undefined;
	onChoose: () => void;
	onSend: (sql: string) => void;
}

/** What one person gets from the database, and the buttons of the app. */
export function Panel({ who, active, view, touched, result, link, onChoose, onSend }: Props) {
	const { name, role } = texts.people[who];
	const { panel, buttons } = texts;
	const average = view && consumption(view.log);
	const inside = view !== null && (view.golf !== null || view.log.length > 0);
	const furthest = Math.max(86655, ...(view?.log.map(({ km }) => km) ?? []));

	return (
		<section className={`panel ${who}`} data-active={active} aria-label={name}>
			<button type="button" className="be" aria-pressed={active} onClick={onChoose}>
				<strong>{name}</strong> <span>{role}</span>
				{view && <em>{panel.rows(view.log.length)}</em>}
			</button>
			<div className="sees">
				{inside && (
					<p className="average">
						<span>{panel.car}</span>
						<b>{average === null ? '–' : oneDecimal(average)}</b>
						<span>{average === null ? panel.noConsumption : panel.consumption}</span>
					</p>
				)}
				{inside && view.golf?.deleted && <p className="struck">{panel.deletedCar}</p>}
				{inside && view.log.length === 0 && <p>{panel.empty}</p>}
				{view && !inside && (
					<p className="absent">{who === 'cleo' ? panel.nothing : panel.nothingNow}</p>
				)}
				{inside && view.log.length > 0 && (
					<ol className="log">
						{view.log.map((one) => (
							<Row
								key={one.id}
								fillup={one}
								active={active}
								touched={touched.includes(one.id)}
								onSend={onSend}
							/>
						))}
					</ol>
				)}
				{view && (
					<p className="besides">
						{view.people.length > 0 &&
							`${panel.inTheCar} ${view.people
								.filter((one) => one.isMember)
								.map((one) => one.name)
								.join(', ')}. `}
						{view.others.length > 0 && panel.others(view.others)}{' '}
						{view.links.map(({ used, until }) => panel.link(used, until)).join(' ')}
					</p>
				)}
				{active && view && (
					<div className="buttons">
						{link && who !== 'ana' && (
							<button type="button" className="open" onClick={() => onSend(moves.open(link))}>
								{buttons.open}
							</button>
						)}
						<button type="button" onClick={() => onSend(moves.log(furthest + 640))}>
							{buttons.log}
						</button>
						<button type="button" onClick={() => onSend(moves.link())}>
							{buttons.link}
						</button>
						{view.people
							.filter((one) => one.isMember)
							.map((one) => (
								<button key={one.id} type="button" onClick={() => onSend(moves.leave(one.id, who))}>
									{buttons.remove(one.name)}
								</button>
							))}
						<button
							type="button"
							onClick={() => onSend(view.golf?.deleted ? moves.restoreCar() : moves.removeCar())}
						>
							{view.golf?.deleted ? buttons.restoreCar : buttons.deleteCar}
						</button>
					</div>
				)}
				{active && result && (
					<p className="result">
						{result}. <a href="#answer">{buttons.why}</a>
					</p>
				)}
			</div>
		</section>
	);
}

interface RowProps {
	fillup: FillUp;
	active: boolean;
	touched: boolean;
	onSend: (sql: string) => void;
}

function Row({ fillup, active, touched, onSend }: RowProps) {
	const { panel, buttons } = texts;
	const [editing, setEditing] = useState(false);
	const { id, km, liters, author, deleted } = fillup;
	const station = fillup.station ?? (fillup.stationHidden ? panel.hiddenStation : panel.noStation);
	const when = day(fillup.day);

	return (
		<li className={deleted ? 'deleted' : undefined} data-touched={touched} data-id={id}>
			<span className="day">{when}</span>
			<span className="km">
				{thousands(km)} <small>{panel.km}</small>
			</span>
			{editing && active ? (
				<form
					className="edit"
					onSubmit={(event) => {
						event.preventDefault();
						const typed = new FormData(event.currentTarget).get('liters');
						setEditing(false);
						onSend(moves.correct(id, Number(typed)));
					}}
				>
					<input
						name="liters"
						type="number"
						step="0.1"
						defaultValue={liters}
						aria-label={buttons.litersOf(when)}
						required
						autoFocus
					/>
					<button type="submit">{buttons.save}</button>
					<button type="button" onClick={() => setEditing(false)}>
						{buttons.cancel}
					</button>
				</form>
			) : (
				<>
					<span className="liters">
						{oneDecimal(liters)} {panel.liters}
					</span>
					<span className="author">{nameOf(author)}</span>
					<span className="station">{station}</span>
					{active && (
						<span className="does">
							{deleted ? (
								<button type="button" onClick={() => onSend(moves.restore(id))}>
									{buttons.restore}
								</button>
							) : (
								<>
									<button type="button" onClick={() => setEditing(true)}>
										{buttons.correct}
									</button>
									<button
										type="button"
										aria-label={buttons.deleteOf(when)}
										onClick={() => onSend(moves.remove(id))}
									>
										{buttons.delete}
									</button>
								</>
							)}
						</span>
					)}
				</>
			)}
		</li>
	);
}
