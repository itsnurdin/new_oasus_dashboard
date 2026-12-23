import type { ChartId } from '@/config/charts';
import { inExecuteTime, type TradingDay } from '@/lib/trading-day';
import {
	NO_ORDER,
	NO_ORDER_ANOMALY,
	NO_ORDER_EGVA,
	NO_ORDER_INV_OUTSIDE,
	NO_ORDER_NO_TICKET,
	NO_ORDER_OUTSIDE_EXECUTE,
	NO_ORDER_OUTSIDE_WINDOW,
	NO_ORDER_SHADOWVOID,
	NO_ORDER_STALE,
	type Phase,
	type SideRead,
	storyLabelOf,
} from './inversion';
import {
	type Dated,
	datedOf,
	isDePrio,
	isEgvaTspHolder,
	isShadowVoid,
	type SstPoint,
	type TspWindow,
} from './tsp-windows';

/**
 * The order machine of the TSP Log (D60 = operator decisions D-51, 2026-12-15). Pure; reads only the sst records and
 * the windows of `tsp-windows.ts`. The executor (`oasus_trade` derive.py) ports this file one to one.
 *
 * What is an order (E2, E10): a record whose story_action, without its `{tag}`, is `[InV ]FrA<n>-<cMR|nMR> AO` or
 * `... AC`, with an optional ` | <tail>` (a tail close is ONE close order). Position key = `FrA<n>-<cMR|nMR>`.
 * `FSP`, `AQH`, `Inversion-...`, `cMCE`, landing, `regSVA`, `preAQ`, `general-preMCE` and a `FHR ` prefixed row are
 * NOT orders.
 *
 * Records are walked in the order of `datedOf` (stored clock to the second, then sst id), with one state per chart:
 * - eGVA chart state (E5): a record whose status is an `eGVA #tSP-N` holder switches it on; a dePrio record of the
 *   chart (any dePrio token) switches it off, and the state ends at the trading day end. While it is on, no NEW order
 *   of the chart opens.
 * - ledger: one ticket per (chart, position key). An effective AO sets the ticket, an effective AC deletes it.
 *
 * An AO is NOT an order, in this order of checks (the first that applies is the reason):
 *   1. `#shadowVoid` in its status (E1, E11)             -> `shadowVoid`
 *   2. the chart is in the eGVA state (E5)                -> `egva`
 *   3. InV AO whose minute is in no iSP window (E4)       -> `inv-outside-isp`
 *   4. InV AO in the dePrio minute of its iSP window that sorts AFTER the dePrio record (E7) -> `anomaly`,
 *      reported `inv-after-dePrio`
 *   5. AO without InV inside an iSP window (E10)          -> `anomaly`, reported `plain-in-iSP`
 *   6. AO without InV in no window at all (F3, fail closed) -> `outside-window`
 *   7. AO read as FSA (shadow side of its joined B row, F1)  -> `fsa`, shown `No order (shadow)`
 *   8. AO outside the real execute time of its zone (D-56, `inExecuteTime`: HH:MM, both ends inclusive; Zone 1 01:00-11:00,
 *      Zone 2 07:00-17:00, Zone 3 13:00-23:00) -> `outside_execute_time`; it opens no ticket
 * An InV AO (3) is an `anomaly`, reported `inv-after-dePrio`, when an iSP window of the same chart and trading day
 * was closed by a dePrio record that sorts BEFORE it and no iSP window holds its minute (E7, F2: any later minute).
 * The execute time is asked of an AO only: an AC closes its ticket at any minute of the trading day, also in the extra time.
 * An AC closes the ticket of its chart and key, inside or outside the window, whatever its status (E1 exception,
 * E5, E7) and with the inversion of the ticket. It is NOT an order when there is no ticket (`no-ticket`; reason
 * `shadowVoid` / `egva` when it carries them), or the ticket was opened on an earlier trading day (`stale-ticket`, E3:
 * the ticket stays open, the operator closes it by hand).
 * Window membership is by minute (`tsp-windows.ts`). The side of an order is NOT decided here: it comes from the B
 * row (E9). The caller may pass `sides` (side read per order record id, from the joined B rows): an AO read as `Shadow`
 * (FSA) is refused (`fsa`) and opens no ticket; an AC read as `Shadow` is judged like any AC (it closes an existing
 * ticket, F1). Without `sides` nothing is read as FSA.
 */
export type NoOrderReason =
	| 'shadowVoid'
	| 'egva'
	| 'inv-outside-isp'
	| 'outside-window'
	| 'fsa'
	| 'outside_execute_time'
	| 'anomaly'
	| 'stale-ticket'
	| 'no-ticket';

export interface OrderLabel {
	/** The `InV ` prefix is present. */
	readonly inv: boolean;
	/** Position key, `FrA1-nMR`. */
	readonly key: string;
	/** Label without prefix and tail, `FrA1-nMR AO`; it is the join key to the StoryChar part of a B row. */
	readonly label: string;
	readonly phase: Phase;
}

export interface OrderDecision {
	readonly id: number;
	readonly chart: ChartId;
	readonly day: TradingDay;
	readonly minute: string;
	readonly phase: Phase;
	readonly label: string;
	readonly key: string;
	/** The record carries the `InV ` prefix. */
	readonly inv: boolean;
	/** The order is sent. */
	readonly effective: boolean;
	/** Effective only: the broker side is the opposite of the side read (an AC takes the inversion of its ticket). */
	readonly inverted: boolean;
	/** An effective AC: the sst id of the AO whose ticket it closes (F2: it may lie after the window end); else null. */
	readonly openedBy: number | null;
	/** An effective AC: the side read of the AO that opened the ticket (null when `sides` did not know it); else null. */
	readonly ticketSide: SideRead | null;
	readonly reason: NoOrderReason | null;
}

/** An order record the machine refused because it does not fit its window (never silent). */
export interface OrderAnomaly {
	readonly kind: 'inv-after-dePrio' | 'plain-in-iSP';
	readonly chart: ChartId;
	readonly day: TradingDay;
	readonly minute: string;
	readonly id: number;
}

export interface BrokerOrders {
	/** One decision per order record, by sst id. */
	readonly decisions: ReadonlyMap<number, OrderDecision>;
	/** Records that never trade: no-order decisions, and records of the eGVA state or with `#shadowVoid` (no Broker pips). */
	readonly blocked: ReadonlySet<number>;
	/** Records whose status holds `#shadowVoid` (E11: they show `No order (shadowVoid)`). */
	readonly shadowVoid: ReadonlySet<number>;
	readonly anomalies: readonly OrderAnomaly[];
}

const ORDER_LABEL = /^(InV\s+)?(FrA\d+-(?:cMR|nMR))\s+(AO|AC)(?:\s*\|.*)?$/;

/** The order label of a story_action, or null when the record is no order (E2). */
export function orderLabelOf(storyAction: string | null | undefined): OrderLabel | null {
	const match = ORDER_LABEL.exec(storyLabelOf(storyAction ?? ''));
	if (!match?.[2] || !match[3]) return null;
	return {
		inv: match[1] !== undefined,
		key: match[2],
		label: `${match[2]} ${match[3]}`,
		phase: match[3] === 'AO' ? 'open' : 'close',
	};
}

const NO_ORDER_TEXT: Record<NoOrderReason, string> = {
	shadowVoid: NO_ORDER_SHADOWVOID,
	egva: NO_ORDER_EGVA,
	'inv-outside-isp': NO_ORDER_INV_OUTSIDE,
	'outside-window': NO_ORDER_OUTSIDE_WINDOW,
	fsa: NO_ORDER,
	outside_execute_time: NO_ORDER_OUTSIDE_EXECUTE,
	anomaly: NO_ORDER_ANOMALY,
	'stale-ticket': NO_ORDER_STALE,
	'no-ticket': NO_ORDER_NO_TICKET,
};

/** The Broker order text of a refused order. */
export const noOrderText = (reason: NoOrderReason): string => NO_ORDER_TEXT[reason];

interface Ticket {
	readonly inv: boolean;
	readonly day: TradingDay;
	/** The sst id of the AO that opened it. */
	readonly id: number;
	readonly side: SideRead | null;
}

const afterRecord = (a: Dated, b: Dated): boolean =>
	a.sort === b.sort ? a.point.id > b.point.id : a.sort > b.sort;

/** The window of the chart that holds the minute (the two kinds never overlap), or null. */
function windowAt(windows: readonly TspWindow[], chart: ChartId, minute: string): TspWindow | null {
	return (
		windows.find(
			(window) => window.chart === chart && window.open <= minute && minute <= window.close,
		) ?? null
	);
}

interface OpenCheck {
	readonly reason: NoOrderReason | null;
	readonly anomaly: OrderAnomaly['kind'] | null;
}

/** An iSP window of the chart and trading day was closed by a dePrio record that sorts before `entry` (E7, F2). */
function ispClosedBefore(
	entry: Dated,
	windows: readonly TspWindow[],
	byId: ReadonlyMap<number, Dated>,
): boolean {
	return windows.some((window) => {
		if (
			window.kind !== 'iSP' ||
			window.chart !== entry.point.chart ||
			window.day !== entry.day ||
			window.closedBy !== 'dePrio' ||
			window.closeId === null
		)
			return false;
		const closer = byId.get(window.closeId);
		return closer !== undefined && afterRecord(entry, closer);
	});
}

function checkOpen(
	entry: Dated,
	label: OrderLabel,
	egva: boolean,
	windows: readonly TspWindow[],
	byId: ReadonlyMap<number, Dated>,
	side: SideRead | undefined,
	zone: string | null | undefined,
): OpenCheck {
	if (isShadowVoid(entry.point.status)) return { reason: 'shadowVoid', anomaly: null };
	if (egva) return { reason: 'egva', anomaly: null };
	const window = windowAt(windows, entry.point.chart, entry.minute);
	const isp = window?.kind === 'iSP' ? window : null;
	const afterDePrio: OpenCheck = { reason: 'anomaly', anomaly: 'inv-after-dePrio' };
	if (label.inv) {
		if (!isp)
			return ispClosedBefore(entry, windows, byId)
				? afterDePrio
				: { reason: 'inv-outside-isp', anomaly: null };
		const closer = isp.closeId === null ? null : (byId.get(isp.closeId) ?? null);
		if (
			isp.closedBy === 'dePrio' &&
			closer &&
			entry.minute === isp.close &&
			afterRecord(entry, closer)
		)
			return afterDePrio;
	} else {
		if (isp) return { reason: 'anomaly', anomaly: 'plain-in-iSP' };
		if (!window) return { reason: 'outside-window', anomaly: null };
	}
	if (side === 'Shadow') return { reason: 'fsa', anomaly: null };
	return {
		reason: inExecuteTime(entry.minute, zone) ? null : 'outside_execute_time',
		anomaly: null,
	};
}

/** Every order decision of the records of ONE zone (default Zone 1), given the windows of the same records (`windowsOf`). */
export function brokerOrdersOf(
	points: readonly SstPoint[],
	windows: readonly TspWindow[],
	sides: ReadonlyMap<number, SideRead> = new Map(),
	zone?: string | null,
): BrokerOrders {
	const dated = datedOf(points, zone);
	const byId = new Map(dated.map((entry) => [entry.point.id, entry]));
	const decisions = new Map<number, OrderDecision>();
	const blocked = new Set<number>();
	const shadowVoid = new Set<number>();
	const anomalies: OrderAnomaly[] = [];
	const chartState = new Map<ChartId, { readonly day: TradingDay; readonly on: boolean }>();
	const ledger = new Map<string, Ticket>();
	for (const entry of dated) {
		const { point } = entry;
		const state = chartState.get(point.chart);
		let egva = state !== undefined && state.day === entry.day ? state.on : false;
		if (isDePrio(point.status)) egva = false;
		else if (isEgvaTspHolder(point.status)) egva = true;
		chartState.set(point.chart, { day: entry.day, on: egva });
		const shadow = isShadowVoid(point.status);
		if (shadow) shadowVoid.add(point.id);
		const label = orderLabelOf(point.storyAction);
		if (!label) {
			if (egva || shadow) blocked.add(point.id);
			continue;
		}
		const ticketKey = `${point.chart}|${label.key}`;
		let reason: NoOrderReason | null = null;
		let inverted = false;
		let openedBy: number | null = null;
		let ticketSide: SideRead | null = null;
		if (label.phase === 'open') {
			const side = sides.get(point.id);
			const check = checkOpen(entry, label, egva, windows, byId, side, zone);
			reason = check.reason;
			if (check.anomaly)
				anomalies.push({
					kind: check.anomaly,
					chart: point.chart,
					day: entry.day,
					minute: entry.minute,
					id: point.id,
				});
			if (reason === null) {
				inverted = label.inv;
				ledger.set(ticketKey, {
					inv: label.inv,
					day: entry.day,
					id: point.id,
					side: sides.get(point.id) ?? null,
				});
			}
		} else {
			const ticket = ledger.get(ticketKey);
			if (!ticket) reason = shadow ? 'shadowVoid' : egva ? 'egva' : 'no-ticket';
			else if (ticket.day !== entry.day) reason = 'stale-ticket';
			else {
				inverted = ticket.inv;
				openedBy = ticket.id;
				ticketSide = ticket.side;
				ledger.delete(ticketKey);
			}
		}
		if (reason !== null) blocked.add(point.id);
		decisions.set(point.id, {
			id: point.id,
			chart: point.chart,
			day: entry.day,
			minute: entry.minute,
			phase: label.phase,
			label: label.label,
			key: label.key,
			inv: label.inv,
			effective: reason === null,
			inverted,
			openedBy,
			ticketSide,
			reason,
		});
	}
	return { decisions, blocked, shadowVoid, anomalies };
}
