/** Every upload lives under the room and uploader, so a token can be scoped. */
export const roomUploadPrefix = (roomId: string, userId: string) =>
  `rooms/${roomId}/${userId}/`;
