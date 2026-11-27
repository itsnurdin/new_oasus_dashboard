/** Thrown when a server data request has no valid session. Pages redirect first via requireSession(). */
export class SessionRequiredError extends Error {
	constructor() {
		super('No valid session: the upstream request was not sent.');
		this.name = 'SessionRequiredError';
	}
}
