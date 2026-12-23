import { RefreshCwIcon, TriangleAlertIcon } from 'lucide-react';
import type React from 'react';
import { Button } from '@/components/ui/button';
import { toProblemError } from '@/lib/api/problem';
import type { TradeOrder, TradeOrders } from '@/types/trade';

/**
 * Notices of the MT5 column group (D61). An error says the derived Broker order column is still valid, truncated and
 * unmatched ledger rows are counted and listed. A range with no order, and a zone the executor does not trade, show no
 * notice: every order row already says `No MT5 order` or `Not in demo scope` (D68). The test orders (`watch-fixture` check, connector smoke run) are intentionally not shown (D67,
 * D68); every other unclaimed order is listed.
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

export const NOT_INSTALLED_TEXT =
	'MT5 orders: the trade ledger is not installed on this server (migration P3_036 is not applied).';
export const LOAD_ERROR_TEXT =
	'MT5 orders could not be loaded. The derived Broker order column above is still valid.';
export const TOO_LONG_TEXT =
	'MT5 orders were not requested: the range is longer than 365 days. The derived Broker order column is still valid.';

/** What the page says of an order no TSP Log row claims, e.g. one whose sst row is gone after a regeneration (D-56). */
export const NO_MATCHING_ROW_TEXT = 'no matching row';

const unmatchedLine = (order: TradeOrder): string =>
	`${order.chart} · ${order.tradingDay} · ${order.minuteEt ?? order.closeMinuteEt ?? 'no minute'} ET · ${order.positionKey ?? 'no key'} · ${order.state}${order.mode === 'demo' ? '' : ` · mode ${order.mode}`} · ${NO_MATCHING_ROW_TEXT}`;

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

export function Mt5Notices({ query, tooLong, unmatched, onRetry }: Mt5NoticesProps) {
	if (tooLong) return <Notice slot="mt5-notice-too-long">{TOO_LONG_TEXT}</Notice>;
	const orders = query.data;
	// A refetch that fails while earlier data exists keeps that data in use: the error notice AND the notices of the data.
	const error = query.isError ? <ErrorNotice error={query.error} onRetry={onRetry} /> : null;
	if (!orders) return error;
	return (
		<>
			{error}
			{orders.truncated ? (
				<Notice slot="mt5-notice-truncated" tone="warning">
					Showing the first {orders.orders.length.toLocaleString('en-US')} MT5 orders of
					this range. Narrow the range to see the rest.
				</Notice>
			) : null}
			{unmatched.length > 0 ? (
				<Notice slot="mt5-notice-unmatched" tone="warning">
					<span>
						{unmatched.length.toLocaleString('en-US')} MT5 order
						{unmatched.length === 1 ? '' : 's'} of this range match no TSP Log row
						(orphan close, another order on the same key, a chart or mode outside the
						demo scope, outside the visible rows, an opening outside the execute time,
						or a Set Story row that no longer exists).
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
