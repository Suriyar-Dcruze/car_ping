// Creates the isolated carping_auth_test database so `npm test` never truncates the dev data.
import pg from 'pg';
const admin = new pg.Client({ connectionString: 'postgres://carping:carping@localhost:5433/carping_auth' });
await admin.connect();
const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'carping_auth_test'");
if (!rowCount) await admin.query('CREATE DATABASE carping_auth_test');
await admin.end();
