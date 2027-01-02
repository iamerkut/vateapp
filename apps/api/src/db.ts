import { shownAge } from './age.js';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { settings } from './config.js';
export interface SQL {
  query<T extends QueryResultRow = any>(
    text: string,
    values?: any[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
}
@Injectable()
export class Db implements SQL, OnModuleDestroy {
  readonly pool = new Pool({
    connectionString: settings().DATABASE_URL,
    max: 12,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });
  query<T extends QueryResultRow = any>(text: string, values: any[] = []) {
    return this.pool.query<T>(text, values);
  }
  async tx<T>(fn: (db: SQL) => Promise<T>): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      const result = await fn(c);
      await c.query('COMMIT');
      return result;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
  async onModuleDestroy() {
    await this.pool.end();
  }
}
export const goldSQL = (alias = 'u') =>
  `EXISTS(SELECT 1 FROM subscriptions s WHERE s.user_id=${alias}.id AND s.status IN ('active','trialing') AND s.paid_until>now()) AND NOT ${alias}.billing_hold`;
export async function user(db: SQL, id: string, lock = false) {
  return (
    await db.query(
      `SELECT u.*,${goldSQL()} AS gold FROM users u WHERE u.id=$1 ${lock ? 'FOR UPDATE OF u' : ''}`,
      [id],
    )
  ).rows[0];
}
/** What only a live contact (Swipe card, invitation, call) shows about someone. */
export const cardDetails = (u: any) => ({
  bio:
    u.status !== 'deleted' && u.profile.showBio === true
      ? ((u.profile.bio || '').trim() as string)
      : '',
  age: shownAge(u.birth_year),
});
export function person(u: any, own = false) {
  return {
    id: u.id,
    name: u.status === 'deleted' ? 'Silinmiş hesap' : u.profile.name,
    color: 'coral',
    avatar: u.avatar || null,
    city: own || u.profile.showRegion ? u.profile.city : '',
    country: own || u.profile.showRegion ? u.profile.country : '',
    language: u.profile.language || 'Türkçe',
    rating: Number(u.rating || 0),
    reviews: Number(u.reviews || 0),
    gold: !!u.gold,
  };
}
