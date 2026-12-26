import { listPortfolios } from '#lib/server/services/portfolios.js';
import { listStrategies } from '#lib/server/services/strategies.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [strategies, portfolios] = await Promise.all([listStrategies(), listPortfolios()]);
	return {
		strategies: strategies.map(({ id, slug, name, cadence, version, versionCreatedAt }) => ({
			slug,
			name,
			cadence,
			version,
			versionCreatedAt,
			portfolios: portfolios.filter((p) => p.strategyId === id).map((p) => p.name)
		}))
	};
};
