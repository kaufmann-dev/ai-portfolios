import { getStatus } from '#lib/server/services/status.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => getStatus();
