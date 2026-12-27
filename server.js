import 'dotenv/config';
import __route0 from './routes/auth.routes.js';
import __route1 from './routes/shop.routes.js';
import __route2 from './routes/product.routes.js';
import __route3 from './routes/category.routes.js';
import __route4 from './routes/customer.routes.js';
import __route5 from './routes/supplier.routes.js';
import __route6 from './routes/bill.routes.js';
import __route7 from './routes/payment.routes.js';
import __route8 from './routes/inventory.routes.js';
import __route9 from './routes/report.routes.js';
import __route10 from './routes/media.routes.js';
import __route11 from './routes/market.routes.js';
import __route12 from './routes/businessCategory.routes.js';
import __route13 from './routes/shopkeeperRequest.routes.js';
import __route14 from './routes/appointment.routes.js';
import __route15 from './routes/admin.routes.js';
import __route16 from './routes/requirement.routes.js';
import __route17 from './routes/notification.routes.js';
import __route18 from './routes/communication.routes.js';
import * as __cjsModule19 from './utils/uploadPath.js';
import * as __cjsModule20 from './utils/realtime.js';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import http from 'node:http';
import connectDB from './config/db.js';
import errorHandler from './middleware/errorHandler.middleware.js';
import getCorsOrigins from './utils/corsOrigins.js';
import { connectRedis } from './config/redis.js';

const { getUploadRoot } = __cjsModule19;
const { initializeRealtime } = __cjsModule20;

const app = express();
const isProduction = process.env.NODE_ENV === 'production'
  || process.env.VERCEL_ENV === 'production';
const isDevelopment = !isProduction;

if (isProduction) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 ||
      process.env.JWT_SECRET === 'your_super_secret_jwt_key_change_this') {
    throw new Error('Set a unique JWT_SECRET of at least 32 characters in production');
  }
  if (!process.env.FRONTEND_URL) {
    throw new Error('FRONTEND_URL is required in production');
  }
}

const allowedOrigins = getCorsOrigins();

connectDB();
connectRedis();

// Security middleware
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    return callback(null, !origin || allowedOrigins.includes(origin));
  },
  credentials: true
}));
app.use(cookieParser());

app.use((req, res, next) => {
  const unsafeMethod = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  if (
    unsafeMethod &&
    req.cookies?.storehub_session &&
    req.get('X-Requested-With') !== 'XMLHttpRequest'
  ) {
    return res.status(403).json({ success: false, message: 'Invalid request origin' });
  }
  return next();
});

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDevelopment ? 1000 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later' }
});
app.use('/api/', limiter);
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDevelopment ? 500 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  // Session probes should not consume the login-attempt budget.
  skip: (req) => req.method === 'GET' && req.path === '/me',
  message: { success: false, message: 'Too many authentication attempts, please try again later' }
});
app.use('/api/auth', authLimiter);

// Body parsing
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Compression
app.use(compression());

// Logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Static files
app.use('/uploads', express.static(getUploadRoot()));

// ==================== ROUTES ====================
app.use('/api/auth', __route0);
app.use('/api/shop', __route1);
app.use('/api/products', __route2);
app.use('/api/categories', __route3);
app.use('/api/customers', __route4);
app.use('/api/suppliers', __route5);
app.use('/api/bills', __route6);
app.use('/api/payments', __route7);
app.use('/api/inventory', __route8);
app.use('/api/reports', __route9);
app.use('/api/media', __route10);
app.use('/api/market', __route11);
app.use('/api/business-categories', __route12);
app.use('/api/shopkeeper-requests', __route13);
app.use('/api/appointments', __route14);
app.use('/api/admin', __route15);
app.use('/api/requirements', __route16);
app.use('/api/notifications', __route17);
app.use('/api/communications', __route18);

// Health check
app.get('/', (req, res) => {
  res.json({ success: true, message: 'KiranaGo backend is running', health: '/api/health' });
});

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'storeHub API is running', timestamp: new Date() });
});

// Error handler
app.use(errorHandler);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

const PORT = process.env.PORT || 5000;
const httpServer = http.createServer(app);
initializeRealtime(httpServer);
httpServer.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT} in ${process.env.NODE_ENV} mode`);
});

export default app;
