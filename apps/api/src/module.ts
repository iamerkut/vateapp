import { Module } from '@nestjs/common';
import { Db } from './db.js';
import { Cache, Events } from './redis.js';
import { AuthService, SessionGuard, AdminGuard } from './auth.js';
import { Media } from './media.js';
import { Calls } from './calls.js';
import { Matching } from './matching.js';
import { State } from './state.js';
import { Billing } from './billing.js';
import { Social } from './social.js';
import { Push } from './push.js';
import { VateHour } from './vate-hour.js';
import { DirectCalls } from './direct-calls.js';
import { Swipe } from './swipe.js';
import { Retention } from './retention.js';
import { Account } from './account.js';
import { Support } from './support.js';
import { Google } from './google.js';
import { Referrals } from './referrals.js';
import { Metrics } from './metrics.js';
import { Risk } from './risk.js';
import { Avatars } from './avatars.js';
import { Contracts } from './contracts.js';
import { Gateway } from './gateway.js';
import { PublicController, AppController, AdminController } from './controllers.js';
const services = [
  Db,
  Cache,
  Events,
  AuthService,
  SessionGuard,
  AdminGuard,
  Media,
  Calls,
  Matching,
  State,
  Billing,
  Push,
  VateHour,
  DirectCalls,
  Swipe,
  Social,
  Retention,
  Account,
  Support,
  Google,
  Referrals,
  Metrics,
  Risk,
  Avatars,
  Contracts,
];
@Module({ providers: services, exports: services })
export class CoreModule {}
@Module({
  imports: [CoreModule],
  controllers: [PublicController, AppController, AdminController],
  providers: [Gateway],
})
export class ApiModule {}
