import { Server } from 'socket.io';
import * as __cjsModule1 from './authCookie.js';
import jwt from 'jsonwebtoken';
import User from '../models/User.models.js';
import * as authDbc from '../dbc/auth.dbc.js';

const { AUTH_COOKIE_NAME } = __cjsModule1;


let io;

const getCookieToken = (header = '') => {
  const pair = header.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${AUTH_COOKIE_NAME}=`));
  return pair ? decodeURIComponent(pair.slice(AUTH_COOKIE_NAME.length + 1)) : null;
};

const initializeRealtime = (httpServer) => {
  const isProduction = process.env.NODE_ENV === 'production';
  const allowedOrigins = isProduction
    ? (process.env.FRONTEND_URL || '').split(',').map((value) => value.trim()).filter(Boolean)
    : ['http://localhost:5173', 'http://localhost:3000'];

  io = new Server(httpServer, {
    cors: { origin: allowedOrigins, credentials: true },
    serveClient: false
  });

  io.use(async (socket, next) => {
    try {
      const token = getCookieToken(socket.handshake.headers.cookie)
        || socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));

      const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      if (await authDbc.isTokenBlacklisted(token)) {
        return next(new Error('Session has been revoked'));
      }

      const user = await User.findById(decoded.id)
        .select('_id name role shop isActive +tokenVersion')
        .lean();
      if (
        !user ||
        !user.isActive ||
        decoded.tokenVersion !== user.tokenVersion
      ) {
        return next(new Error('Session is invalid'));
      }

      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.user._id}`);
  });

  return io;
};

const emitToUser = (userId, event, payload) => {
  if (io && userId) io.to(`user:${userId}`).emit(event, payload);
};

const disconnectUser = (userId) => {
  if (io && userId) io.in(`user:${userId}`).disconnectSockets(true);
};

export { disconnectUser, emitToUser, initializeRealtime };
