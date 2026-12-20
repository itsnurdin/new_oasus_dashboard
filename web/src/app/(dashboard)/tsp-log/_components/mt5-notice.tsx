import { RefreshCwIcon, TriangleAlertIcon } from 'lucide-react';
import type React from 'react';
import { Button } from '@/components/ui/button';
import { toProblemError } from '@/lib/api/problem';
import type { TradeOrder, TradeOrders, TradeSwitch } from '@/types/trade';
import { etFillText, mt5Number, mt5Ticket } from '../_lib/mt5-format';
import { mt5NotTradedText } from '../_lib/mt5-orders';

/**
 * Notices of the MT5 column group (D61). Nothing is hidden: zero orders says so and names the order switch, an error says
 * the derived Broker order column is still valid, truncated and unmatched ledger rows are counted and listed.
 */
function Notice({
	slot,
	children,
	tone = 'info',
}: {
	slot: string;
	children: React.ReactNode;
	tone?: 'info' | 'warning';
}) {
	return (
		<div
			data-slot={slot}
			role="status"
			className={
				tone === 'warning'
					? 'flex items-start gap-2 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-xs text-foreground'
					: 'flex items-start gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-xs text-foreground'
			}
		>
			<TriangleAlertIcon
				aria-hidden
				className={`mt-0.5 size-4 shrink-0 ${tone === 'warning' ? 'text-warning' : 'text-muted-foreground'}`}
			/>
			<div className="flex min-w-0 flex-col gap-1">{children}</div>
		</div>
	);
}

/** `kill true` -> `kill engaged`, `armed false` -> `auto execution off` (armed needs the kill switch off). */
export function switchText(state: TradeSwitch): string {
	const kill = state.kill ? 'kill engaged' : 'kill off';
	const auto = state.armed && !state.kill ? 'auto execution on' : 'auto execution off';
	return `Order switch: ${kill}, ${auto} (changed ${state.changedAtEt.slice(0, 19).replace('T', ' ')} ET)`;
}

export function emptyText(orders: TradeOrders, range?: { start: string; end: string }): string {
	const from = range?.start ?? orders.range.from;
	const to = range?.end ?? orders.range.to;
	const head = `MT5 orders: none in this range. The demo ledger holds no order from ${from} to ${to}.`;
	return orders.switch
		? `${head} ${switchText(orders.switch)}.`
		: `${head} The order switch state is not recorded.`;
}

export const NOT_INSTALLED_TEXT =
	'MT5 orders: the trade ledger is not installed on this server (migration P3_036 is not applied).';
export const LOAD_ERROR_TEXT =
	'MT5 orders could not be loaded. The derived Broker order column above is still valid.';
export const TOO_LONG_TEXT =
	'MT5 orders were not requested: the range is longer than 365 days. The derived Broker order column is still valid.';

const unmatchedLine = (order: TradeOrder): string =>
	`${order.chart} · ${order.tradingDay} · ${order.minuteEt ?? order.closeMinuteEt ?? 'no minute'} ET · ${order.positionKey ?? 'no key'} · ${order.state}${order.mode === 'demo' ? '' : ` · mode ${order.mode}`}`;

/** The test orders of the `watch-fixture` hardcoded-ingest check are real demo orders but no engine signal. */
export const fixtureNoticeText = (count: number): string =>
	`${count.toLocaleString('en-US')} MT5 demo test order${count === 1 ? '' : 's'} of this range come from the hardcoded-ingest check (watch-fixture, key FrA9 + 4 digits). They are real orders at the broker but no Set Story row exists for them, so no TSP Log row matches by design.`;

const FIXTURE_COLUMNS = [
	'Chart',
	'Trading day',
	'Key',
	'Symbol',
	'Ticket',
	'Side',
	'Open (ET)',
	'Close (ET)',
	'Status',
	'Profit',
] as const;

const dash = (value: string | null): string => value ?? '—';

/** The cells of one test order, every value as the ledger holds it (a dash for null, never 0). */
export function fixtureCells(order: TradeOrder): readonly string[] {
	return [
		order.chart,
		order.tradingDay,
		dash(order.positionKey),
		dash(order.symbol),
		mt5Ticket(order.ticket),
		dash(order.type),
		dash(etFillText(order.timeEt)),
		dash(etFillText(order.closeTimeEt)),
		`${order.state} · ${dash(order.status)} / ${dash(order.closeStatus)}`,
		mt5Number(order.profit),
	];
}

/** Result of the hardcoded-ingest test orders: one row per order, nothing dropped (the check proves the six charts execute). */
function FixtureTable({ orders }: { orders: readonly TradeOrder[] }) {
	return (
		<div className="overflow-x-auto">
			<table
				data-slot="mt5-fixture-table"
				className="w-full border-collapse text-left font-mono"
			>
				<caption className="sr-only">
					MT5 demo test orders of the hardcoded-ingest check, one row per order
				</caption>
				<thead>
					<tr className="text-muted-foreground">
						{FIXTURE_COLUMNS.map((name) => (
							<th key={name} scope="col" className="px-2 py-1 font-medium">
								{name}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{orders.map((order) => (
						<tr
							key={`${order.openIdemKey ?? ''}|${order.closeIdemKey ?? ''}`}
							className="border-t border-border"
						>
							{fixtureCells(order).map((text, index) => (
								<td
									key={FIXTURE_COLUMNS[index]}
									className="px-2 py-1 whitespace-nowrap tabular-nums"
								>
									{text}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

export interface Mt5NoticesProps {
	readonly query: {
		readonly data?: TradeOrders;
		readonly error: unknown;
		readonly isError: boolean;
		readonly isPending: boolean;
	};
	/** The range is too long to ask for (more than 365 days). */
	readonly tooLong: boolean;
	readonly unmatched: readonly TradeOrder[];
	/** Orders of the `watch-fixture` check: listed apart, they are tests and have no TSP Log row by design. */
	readonly fixtures?: readonly TradeOrder[];
	/** The trading-day range the user asked for (the request starts one day earlier). */
	readonly range?: { readonly start: string; readonly end: string };
	readonly onRetry: () => void;
}

function ErrorNotice({ error, onRetry }: { error: unknown; onRetry: () => void }) {
	const notInstalled = toProblemError(error).status === 503;
	return (
		<Notice
			slot={notInstalled ? 'mt5-notice-not-installed' : 'mt5-notice-error'}
			tone="warning"
		>
			<span>{notInstalled ? NOT_INSTALLED_TEXT : LOAD_ERROR_TEXT}</span>
			{notInstalled ? null : (
				<span>
					<Button variant="outline" size="sm" onClick={onRetry}>
						<RefreshCwIcon data-icon="inline-start" />
						Retry MT5 orders
					</Button>
				</span>
			)}
		</Notice>
	);
}

/**
 * A zone the executor does not trade (only Zone 1 is): the MT5 columns say so on every row and no ledger row is asked for or
 * joined. The derived Broker order column stays, computed from the sst records of the zone.
 */
export function Mt5NotTradedNotice({ zone }: { zone: string }) {
	return (
		<Notice slot="mt5-notice-not-traded">
			<span>
				{mt5NotTradedText(zone)}: the demo executor trades Zone 1 only, so MT5 orders are
				not requested for this zone and no Zone 1 order is shown or joined here. The derived
				Broker order column is computed from the sst records of {zone}.
			</span>
		</Notice>
	);
}

export function Mt5Notices({
	query,
	tooLong,
	unmatched,
	fixtures = [],
	range,
	onRetry,
}: Mt5NoticesProps) {
	if (tooLong) return <Notice slot="mt5-notice-too-long">{TOO_LONG_TEXT}</Notice>;
	const orders = query.data;
	// A refetch that fails while earlier data exists keeps that data in use: the error notice AND the notices of the data.
	const error = query.isError ? <ErrorNotice error={query.error} onRetry={onRetry} /> : null;
	if (!orders) return error;
	return (
		<>
			{error}
			{orders.orders.length === 0 ? (
				<Notice slot="mt5-notice-empty">{emptyText(orders, range)}</Notice>
			) : null}
			{orders.truncated ? (
				<Notice slot="mt5-notice-truncated" tone="warning">
					Showing the first {orders.orders.length.toLocaleString('en-US')} MT5 orders of
					this range. Narrow the range to see the rest.
				</Notice>
			) : null}
			{fixtures.length > 0 ? (
				<Notice slot="mt5-notice-fixtures">
					<span>{fixtureNoticeText(fixtures.length)}</span>
					<FixtureTable orders={fixtures} />
				</Notice>
			) : null}
			{unmatched.length > 0 ? (
				<Notice slot="mt5-notice-unmatched" tone="warning">
					<span>
						{unmatched.length.toLocaleString('en-US')} MT5 order
						{unmatched.length === 1 ? '' : 's'} of this range match no TSP Log row
						(orphan close, another order on the same key, a chart or mode outside the
						demo scope, or outside the visible rows).
					</span>
					<ul className="m-0 list-none p-0 font-mono">
						{unmatched.map((order) => (
							<li key={`${order.openIdemKey ?? ''}|${order.closeIdemKey ?? ''}`}>
								{unmatchedLine(order)}
							</li>
						))}
					</ul>
				</Notice>
			) : null}
		</>
	);
}
