import { createServer } from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { initRealtime } from './realtime.js';

const server = createServer(createApp());
initRealtime(server);
server.listen(config.port, () => console.log(`Carping API listening on :${config.port}`));
