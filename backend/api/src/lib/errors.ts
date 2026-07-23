/**
 * An error carrying an HTTP status code. Thrown from service-layer code and
 * translated into a response by the Fastify error handler in app.ts.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
