import type { ChartId } from '@/config/charts';

/** Browser paths. Path literals live only in `src/routes/`. */
export const webRoutes = {
	home: '/',
	login: '/login',
	setStory: {
		index: '/set-story',
		winners: '/set-story/winners',
	},
	/** Single Story: the transaction rows of all six charts. */
	singleStory: '/single-story',
	/** TSP Log: the pipeline rows of one chart, by Magnetic Cycle (MC). */
	tspLog: {
		index: '/tsp-log',
		chart: (chart: ChartId) => `/tsp-log/${chart}`,
	},
	cryptoTest: '/crypto-test',
	/** Legacy path of the Pipeline page; it redirects to `singleStory`. */
	pipeline: '/pipeline',
	chart: '/chart',
	setting: '/setting',
	status: '/status',
} as const;
