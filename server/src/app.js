import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/user.js';
import vehicleRoutes from './routes/vehicles.js';
import messageRoutes from './routes/messages.js';
import adminRoutes from './routes/admin.js';
import { calls, etag, home, notifications } from './routes/misc.js';
import { tagPage } from './routes/tagPage.js';
import shopRoutes from './routes/shop.js';
import { UPLOAD_ROOT } from './services/avatar.js';
import { fileURLToPath } from 'node:url';

const ADMIN_SITE = fileURLToPath(new URL('../admin', import.meta.url));

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors(config.corsOrigins.length ? { origin: config.corsOrigins } : undefined));
  app.use(express.json({ limit: '10kb' }));

  // Photos: random, unguessable filenames. Allow cross-origin so the web app (different port) can display them.
  app.use('/uploads', (_req, res, next) => { res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); next(); },
    express.static(UPLOAD_ROOT, { index: false, dotfiles: 'deny', maxAge: '1h' }));

  app.get('/health', (_req, res) => res.json({ ok: true }));
  // Sticker QR links: other cameras land on an "install the app" page; only the app's scanner reads the code.
  app.use(tagPage);
  app.use('/api/auth', authRoutes);
  app.use('/api/user', userRoutes);
  app.use('/api/vehicles', vehicleRoutes);
  app.use('/api/calls', calls);
  app.use('/api/etag', etag);
  app.use('/api/notifications', notifications);
  app.use('/api/home', home);
  app.use('/api/messages', messageRoutes);
  app.use('/api/shop', shopRoutes);
  app.use('/api/admin', adminRoutes);
  // Admin website (analytics + user details). Data comes from /api/admin, which checks ADMIN_EMAILS.
  app.use('/admin', express.static(ADMIN_SITE, { dotfiles: 'deny', maxAge: 0 }));

  app.use((_req, res) => res.status(404).json({ success: false, message: 'Not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.status && err.status < 500) {
      return res.status(err.status).json({ success: false, message: err.message, ...err.extra });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ success: false, message: 'Invalid request' });
    }
    console.error(err.status ? err.message : err);
    res.status(err.status || 500).json({ success: false, message: err.status ? err.message : 'Something went wrong' });
  });
  return app;
}
