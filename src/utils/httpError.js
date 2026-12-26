// throw httpError(404, 'Not found') anywhere; errorHandler turns it into a JSON response
export const httpError = (status, message) => Object.assign(new Error(message), { status });