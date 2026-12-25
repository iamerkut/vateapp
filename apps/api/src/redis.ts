import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { settings } from './config.js';
export const WORKER_LOOPS = ['deadline', 'cleanup', 'maintenance'] as const;
export type WorkerLoop = (typeof WORKER_LOOPS)[number];
@Injectable()
export class Cache implements OnModuleDestroy {
  readonly client = new Redis(settings().REDIS_URL, {
    maxRetriesPerRequest: 2,
    lazyConnect: false,
  });
  async rate(key: string, limit: number, seconds: number) {
    const count = await this.client.eval(
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",
      1,
      'rate:' + key,
      seconds,
    );
    return Number(count) <= limit;
  }
  async workerHealth() {
    const values = await this.client.mget(WORKER_LOOPS.map((loop) => 'worker:heartbeat:' + loop));
    const loops = Object.fromEntries(
      WORKER_LOOPS.map((loop, i) => [
        loop,
        values[i] ? Math.round((Date.now() - Number(values[i])) / 1000) : null,
      ]),
    );
    return { ok: Object.values(loops).every((age) => age !== null && age <= 15), loops };
  }
  /** Returns true when the user was offline before this call. */
  async markOnline(uid: string) {
    const created = await this.client.set('presence:' + uid, '1', 'EX', 70, 'NX');
    if (!created) await this.client.expire('presence:' + uid, 70);
    return !!created;
  }
  async markOffline(uid: string) {
    return (await this.client.del('presence:' + uid)) > 0;
  }
  async online(uids: string[]) {
    if (!uids.length) return new Set<string>();
    const values = await this.client.mget(uids.map((uid) => 'presence:' + uid));
    return new Set(uids.filter((_, i) => values[i]));
  }
  async onModuleDestroy() {
    await this.client.quit();
  }
}
@Injectable()
export class Events {
  constructor(private cache: Cache) {}
  async publish(users: string[], type = 'refresh', payload: any = {}) {
    try {
      await this.cache.client.publish('anrufix:events', JSON.stringify({ users, type, payload }));
    } catch {
      console.error('Realtime notification unavailable; clients will poll.');
    }
  }
}
