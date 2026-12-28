import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import routes from './routes/index.js';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

const app = express();

// Behind a proxy / load balancer the real client address comes from a header
if (env.trustProxy) app.set('trust proxy', env.trustProxy);

app.use(helmet());

// The mobile app sends no Origin header, so CORS only matters for browsers (a web admin later).
// In production browsers are blocked unless their address is listed in CORS_ORIGINS.
const corsOptions = env.corsOrigins.length
  ? { origin: env.corsOrigins }
  : env.nodeEnv === 'production'
  ? { origin: false }
  : {};
app.use(cors(corsOptions));

app.use(express.json({ limit: '1mb' }));
if (env.nodeEnv !== 'test') app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

// One device cannot flood the whole API: 600 requests per 15 minutes
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1500,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

app.get('/', (req, res) => res.json({ name: 'FuelPay eDFS API', status: 'running' }));
app.use('/api', apiLimiter, routes);

app.use(notFound);
app.use(errorHandler);

export default app;