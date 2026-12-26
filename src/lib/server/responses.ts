/** Turns a ServiceError into the answer of a page or a form; any other error stays unexpected. */
import { error, fail } from '@sveltejs/kit';
import { ServiceError } from './services/errors';

/** Shows the error page with the message of a failed service call. */
export async function orErrorPage<T>(result: Promise<T>): Promise<T> {
	try {
		return await result;
	} catch (e) {
		if (e instanceof ServiceError) error(e.status, e.message);
		throw e;
	}
}

/** Shows the message on the page the form is on. */
export function failMessage(e: unknown) {
	if (!(e instanceof ServiceError)) throw e;
	return fail(e.status, { message: e.message });
}
