import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../config/env.js';

const client = postgres(env.DATABASE_URL);
export const db = drizzle(client);

/** The transaction handle passed to db.transaction((tx) => ...) callbacks. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
