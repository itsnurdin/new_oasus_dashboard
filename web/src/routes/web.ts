import type { ChartId } from '@/config/charts';

/** Browser paths. Path literals live only in `src/routes/`. */
export const webRoutes = {
	home: '/',
	login: '/login',
	setStory: {
		index: '/set-story',
		winners: '/set-story/winners',
	},
	singleStory: {
		index: '/single-story',
		chart: (chart: ChartId) => `/single-story/${chart}`,
	},
	cryptoTest: '/crypto-test',
	/** Legacy path of the TSP Log page; it redirects to `tspLog`. */
	pipeline: '/pipeline',
	tspLog: '/tsp-log',
	chart: '/chart',
	setting: '/setting',
	status: '/status',
} as const;
