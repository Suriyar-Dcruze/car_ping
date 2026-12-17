import pg from 'pg';
import { config } from './config.js';

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });

// An idle client can lose its connection (network blip, server restart).
// Without a listener pg re-emits that as an unhandled 'error' and the whole
// process exits; the pool already discards the broken client, so just log it.
pool.on('error', (err) => {
  console.error('[db] idle client error:', err.message);
});
