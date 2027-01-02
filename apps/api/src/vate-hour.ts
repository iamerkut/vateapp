import { Injectable } from '@nestjs/common';
import { Db } from './db.js';
import { Cache } from './redis.js';
import { Push } from './push.js';
import { settings } from './config.js';

const TIMEZONE = 'Europe/Berlin';
const LENGTH_MS = 3600000;
const REMIND_MS = 600000;
const BATCH = 20;
const berlin = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
});
/** The Berlin wall clock at this moment, written as if it were UTC. */
function wallClock(at: number) {
  const part = Object.fromEntries(berlin.formatToParts(at).map((p) => [p.type, Number(p.value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second);
}

/** The running or next daily hour. Stays at the same Berlin time across clock changes. */
export function vateHour(now = Date.now(), hour = settings().VATE_HOUR) {
  const today = new Date(wallClock(now)).setUTCHours(0, 0, 0, 0);
  for (let day = -1; ; day++) {
    const wall = today + day * 86400000 + hour * 3600000;
    const startsAt = wall - (wallClock(wall) - wall);
    if (startsAt + LENGTH_MS > now) return { startsAt, endsAt: startsAt + LENGTH_MS };
  }
}

@Injectable()
export class VateHour {
  constructor(
    private db: Db,
    private cache: Cache,
    private push: Push,
  ) {}

  /** Sends one reminder per day to people who asked for it, in the ten minutes before the start. */
  async remind(now = Date.now()) {
    const { startsAt } = vateHour(now);
    if (now >= startsAt || startsAt - now > REMIND_MS) return 0;
    // Claimed first: after a crash halfway, some miss a reminder but nobody is disturbed twice.
    if (!(await this.cache.client.set('vate-hour:reminded:' + startsAt, '1', 'PX', 7200000, 'NX')))
      return 0;
    const ids = (
      await this.db.query(
        `SELECT u.id FROM users u
         WHERE u.status='active' AND u.active_call_id IS NULL
           AND u.preferences->'vateHour'='true'::jsonb
           AND EXISTS(SELECT 1 FROM push_subscriptions p WHERE p.user_id=u.id)`,
      )
    ).rows.map((row) => row.id as string);
    for (let i = 0; i < ids.length; i += BATCH)
      await Promise.all(ids.slice(i, i + BATCH).map((id) => this.push.vateHour(id)));
    return ids.length;
  }
}
