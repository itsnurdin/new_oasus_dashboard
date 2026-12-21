import {
	MT5_ET_MISSING_NOTE,
	MT5_MARGIN_NOTE,
	MT5_TIME_NOTE,
	MT5_TIME_SR_NOTE,
	TSP_LOG_MT5_COMMISSION_KEY,
	TSP_LOG_MT5_EQUITY_KEY,
	TSP_LOG_MT5_FILL_ET_KEY,
	TSP_LOG_MT5_MARGIN_KEY,
	TSP_LOG_MT5_PROFIT_KEY,
	TSP_LOG_MT5_SERVER_TIME_KEY,
	TSP_LOG_MT5_STATUS_KEY,
	TSP_LOG_MT5_SWAP_KEY,
} from '@/lib/pipeline-columns';
import { cn } from '@/lib/utils';
import { MT5_DASH, mt5Sign } from '../_lib/mt5-format';
import {
	type Mt5Cell,
	mt5FillTimeMissing,
	mt5Money,
	mt5StatusTitle,
	mt5Text,
} from '../_lib/mt5-orders';

/**
 * The MT5 cells of the TSP Log (D61): the real order of the demo executor next to the derived Broker order. Tokens only
 * (no raw colours). A value the ledger does not hold is a dash with a screen-reader note, never 0.
 */
const STATUS_TONE: Record<Mt5Cell['kind'], string> = {
	filled: 'font-semibold text-success',
	open: 'font-semibold text-info',
	terminal: 'font-semibold text-foreground',
	not_filled: 'font-semibold text-destructive',
	close_pending: 'font-semibold text-warning',
	unknown: 'font-semibold text-warning',
	see_first: 'text-muted-foreground',
	none: 'text-muted-foreground',
	truncated: 'font-semibold text-warning',
	'out-of-scope': 'text-muted-foreground',
	pending: 'text-muted-foreground',
	unavailable: 'text-warning',
	'too-long': 'text-warning',
	'not-traded': 'text-muted-foreground',
	dash: 'text-muted-foreground',
};

const MONEY_KEYS: ReadonlySet<string> = new Set([
	TSP_LOG_MT5_SWAP_KEY,
	TSP_LOG_MT5_COMMISSION_KEY,
	TSP_LOG_MT5_PROFIT_KEY,
]);

const moneyTone = (sign: -1 | 0 | 1 | null): string =>
	sign === null
		? 'text-muted-foreground'
		: sign > 0
			? 'text-success'
			: sign < 0
				? 'text-destructive'
				: 'text-foreground';

/** Title of the Total equity cell: the open row shows the starting equity, the close row the equity at the end (D71). */
const equityTitle = (cell: Mt5Cell): string | undefined =>
	cell.phase === null
		? undefined
		: cell.phase === 'close'
			? 'Total equity: equity at the end of the trade'
			: 'Total equity: starting equity at the beginning of the trade';

function Dash({ slot, note, title }: { slot: string; note: string; title?: string }) {
	return (
		<span data-slot={slot} title={title} className="font-mono text-muted-foreground">
			{MT5_DASH}
			<span className="sr-only"> ({note})</span>
		</span>
	);
}

export function Mt5CellView({ cell, column }: { cell: Mt5Cell; column: string }) {
	const slot = `mt5-${column.replace(/^mt5_/, '').replaceAll('_', '-')}`;
	const text = mt5Text(cell, column);
	if (column === TSP_LOG_MT5_STATUS_KEY && cell.kind === 'see_first')
		return (
			<span
				data-slot="mt5-status"
				data-kind={cell.kind}
				title={mt5StatusTitle(cell)}
				className={cn('font-mono', STATUS_TONE[cell.kind])}
			>
				{MT5_DASH}
				<span className="sr-only"> ({text})</span>
			</span>
		);
	if (column === TSP_LOG_MT5_STATUS_KEY)
		return (
			<span
				data-slot="mt5-status"
				data-kind={cell.kind}
				title={mt5StatusTitle(cell)}
				className={cn('font-mono', STATUS_TONE[cell.kind])}
			>
				{text}
				{cell.kind === 'dash' ? <span className="sr-only"> (no order)</span> : null}
			</span>
		);
	if (text === MT5_DASH) {
		const missing = column === TSP_LOG_MT5_FILL_ET_KEY && mt5FillTimeMissing(cell);
		if (missing)
			return (
				<Dash
					slot={slot}
					title={MT5_ET_MISSING_NOTE}
					note="the broker label could not be converted; not guessed"
				/>
			);
		if (column === TSP_LOG_MT5_MARGIN_KEY && cell.phase === 'close')
			return (
				<Dash
					slot={slot}
					title={MT5_MARGIN_NOTE}
					note="no margin, a closed position holds none"
				/>
			);
		if (column === TSP_LOG_MT5_EQUITY_KEY)
			return <Dash slot={slot} title={equityTitle(cell)} note="no value" />;
		return <Dash slot={slot} note="no value" />;
	}
	if (column === TSP_LOG_MT5_SERVER_TIME_KEY)
		return (
			<span data-slot={slot} title={MT5_TIME_NOTE} className="font-mono tabular-nums">
				{text}
				<span className="sr-only"> {MT5_TIME_SR_NOTE}</span>
			</span>
		);
	if (column === TSP_LOG_MT5_EQUITY_KEY)
		return (
			<span data-slot={slot} title={equityTitle(cell)} className="font-mono tabular-nums">
				{text}
			</span>
		);
	if (column === TSP_LOG_MT5_MARGIN_KEY)
		return (
			<span data-slot={slot} title={MT5_MARGIN_NOTE} className="font-mono tabular-nums">
				{text}
			</span>
		);
	if (MONEY_KEYS.has(column))
		return (
			<span
				data-slot={slot}
				className={cn('font-mono tabular-nums', moneyTone(mt5Sign(mt5Money(cell, column))))}
			>
				{text}
			</span>
		);
	return (
		<span data-slot={slot} className="font-mono tabular-nums">
			{text}
		</span>
	);
}
