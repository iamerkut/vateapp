import { Injectable } from '@nestjs/common';
import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import { settings } from './config.js';
@Injectable()
export class Media {
  readonly config = settings();
  readonly rooms =
    this.config.MEDIA_DRIVER === 'livekit'
      ? new RoomServiceClient(
          this.config.LIVEKIT_URL.replace(/^ws/, 'http'),
          this.config.LIVEKIT_API_KEY,
          this.config.LIVEKIT_API_SECRET,
        )
      : null;
  async create(id: string) {
    if (this.rooms)
      await this.rooms.createRoom({
        name: id,
        maxParticipants: 2,
        emptyTimeout: 60,
        departureTimeout: 20,
      });
  }
  async token(id: string, uid: string) {
    if (!this.rooms) return { driver: 'mock', url: '', token: '' };
    const token = new AccessToken(this.config.LIVEKIT_API_KEY, this.config.LIVEKIT_API_SECRET, {
      identity: uid,
      ttl: '2m',
    });
    token.addGrant({
      roomJoin: true,
      room: id,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
      canPublishSources: [TrackSource.MICROPHONE],
    });
    return { driver: 'livekit', url: this.config.LIVEKIT_URL, token: await token.toJwt() };
  }
  async ready(id: string, uid: string) {
    if (!this.rooms) return true;
    const p = await this.rooms.getParticipant(id, uid);
    return p.tracks.some((t) => t.source === TrackSource.MICROPHONE);
  }
  async close(id: string, members: string[]) {
    if (!this.rooms) return;
    for (const uid of members) {
      try {
        await this.rooms.removeParticipant(id, uid);
      } catch (e: any) {
        if (!this.isMissing(e)) throw e;
      }
    }
    try {
      await this.rooms.deleteRoom(id);
    } catch (e: any) {
      if (!this.isMissing(e)) throw e;
    }
  }
  private isMissing(e: any) {
    return e?.status === 404 || e?.code === 'not_found' || e?.statusCode === 404;
  }
}
