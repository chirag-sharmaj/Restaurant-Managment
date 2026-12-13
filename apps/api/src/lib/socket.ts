import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env';

let io: SocketIOServer | null = null;

export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || origin === 'null' || env.CORS_ORIGIN.includes('*') || env.CORS_ORIGIN.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket) => {
    socket.on('join:outlet', (outletId: string) => {
      if (outletId) socket.join(`outlet:${outletId}`);
    });
    socket.on('join:role', (payload: { outletId: string; role: string }) => {
      if (payload?.outletId && payload?.role) {
        socket.join(`role:${payload.outletId}:${payload.role}`);
      }
    });
    socket.on('join:session', (sessionId: string) => {
      if (sessionId) socket.join(`session:${sessionId}`);
    });
    socket.on('leave:outlet', (outletId: string) => {
      if (outletId) socket.leave(`outlet:${outletId}`);
    });
  });

  return io;
}

export function getIO(): SocketIOServer | null {
  return io;
}

export function emitOutletEvent(outletId: string, event: string, payload: unknown): void {
  io?.to(`outlet:${outletId}`).emit(event, payload);
}

export function emitRoleEvent(outletId: string, role: string, event: string, payload: unknown): void {
  io?.to(`role:${outletId}:${role}`).emit(event, payload);
}

export function emitSessionEvent(sessionId: string, event: string, payload: unknown): void {
  io?.to(`session:${sessionId}`).emit(event, payload);
}
