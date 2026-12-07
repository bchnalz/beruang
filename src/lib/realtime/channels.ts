// Channel naming shared by server and client.
export const roomChannel = (roomId: string) => `room:${roomId}`;
export const userChannel = (userId: string) => `user:${userId}`;
export const REALTIME_EVENT = "event";
/** One presence channel for the whole workspace: who is online or idle. */
export const PRESENCE_CHANNEL = "presence:workspace";
