// Channel naming shared by server and client.
export const roomChannel = (roomId: string) => `room:${roomId}`;
export const userChannel = (userId: string) => `user:${userId}`;
export const REALTIME_EVENT = "event";
