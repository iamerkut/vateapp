import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayInit,
} from '@nestjs/websockets';
import { OnModuleDestroy } from '@nestjs/common';
import type { Server, Socket } from 'socket.io';
import type { Redis } from 'ioredis';
import { AuthService, fromApp, sessionToken } from './auth.js';
import { Cache, Events } from './redis.js';
import { Db } from './db.js';
import { settings } from './config.js';
@WebSocketGateway({ path: '/socket.io', transports: ['websocket'] })
export class Gateway implements OnGatewayConnection, OnGatewayInit, OnModuleDestroy {
  @WebSocketServer() server!: Server;
  private subscriber?: Redis;
  constructor(
    private auth: AuthService,
    private cache: Cache,
    private events: Events,
    private db: Db,
  ) {}
  private async notifyFriends(uid: string) {
    const friends = (
      await this.db.query(
        'SELECT CASE WHEN user_a=$1 THEN user_b ELSE user_a END AS id FROM friendships WHERE user_a=$1 OR user_b=$1',
        [uid],
      )
    ).rows.map((row) => row.id);
    if (friends.length) await this.events.publish(friends, 'presence');
  }
  async handleConnection(socket: Socket) {
    try {
      const { headers, auth } = socket.handshake;
      if (headers.origin !== settings().WEB_ORIGIN && !fromApp({ headers })) {
        socket.disconnect();
        return;
      }
      const token = sessionToken({ headers }, auth?.token);
      const u = await this.auth.session(token);
      if (!u) {
        socket.disconnect();
        return;
      }
      const uid = u.id;
      socket.data.uid = uid;
      await socket.join('user:' + uid);
      if (await this.cache.markOnline(uid)) void this.notifyFriends(uid).catch(() => {});
      const check = setInterval(() => {
        void this.auth
          .session(token)
          .then((current) => {
            if (!current) socket.disconnect();
            else return this.cache.markOnline(uid);
          })
          .catch(() => socket.disconnect());
      }, 30000);
      socket.on('disconnect', () => {
        clearInterval(check);
        void (async () => {
          if ((await this.server.in('user:' + uid).fetchSockets()).length) return;
          if (await this.cache.markOffline(uid)) await this.notifyFriends(uid);
        })().catch(() => {});
      });
    } catch {
      socket.disconnect();
    }
  }
  async afterInit() {
    this.subscriber = this.cache.client.duplicate();
    await this.subscriber.subscribe('anrufix:events');
    this.subscriber.on('message', (_channel, raw) => {
      const e = JSON.parse(raw);
      for (const uid of e.users) this.server.to('user:' + uid).emit(e.type, e.payload);
    });
  }
  async onModuleDestroy() {
    await this.subscriber?.quit();
  }
}
