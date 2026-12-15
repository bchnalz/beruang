import { expect, test } from "@playwright/test";
import { createRoom, newUser } from "./helpers";

test("only the sender edits; sender or room admin deletes", async () => {
  const owner = await newUser("own");
  const member = await newUser("mem");
  const room = await createRoom(owner.api, "Diskusi", false, [member.id]);
  const post = async (api: typeof owner.api, body: string) =>
    (await (await api.post(`/api/rooms/${room}/messages`, { data: { kind: "text", body } })).json()).message;

  const fromMember = await post(member.api, "halo");
  const fromOwner = await post(owner.api, "halo juga");

  expect((await owner.api.patch(`/api/messages/${fromMember.id}`, { data: { body: "diubah" } })).status()).toBe(403);
  const edited = await (await member.api.patch(`/api/messages/${fromMember.id}`, { data: { body: "halo semua" } })).json();
  expect(edited.message.body).toBe("halo semua");
  expect(edited.message.editedAt).toBeTruthy();

  expect((await member.api.delete(`/api/messages/${fromOwner.id}`)).status()).toBe(403);
  expect((await owner.api.delete(`/api/messages/${fromMember.id}`)).ok()).toBe(true);
  const { messages } = await (await owner.api.get(`/api/rooms/${room}/messages`)).json();
  expect(messages.find((m: { id: string }) => m.id === fromMember.id)).toBeUndefined();
});

test("paging by seq returns every message exactly once", async () => {
  const u = await newUser("pager");
  const room = await createRoom(u.api, "Banyak");
  for (let i = 0; i < 60; i++) {
    await u.api.post(`/api/rooms/${room}/messages`, { data: { kind: "text", body: `pesan ${i}` } });
  }
  const first = (await (await u.api.get(`/api/rooms/${room}/messages`)).json()).messages;
  const older = (await (await u.api.get(`/api/rooms/${room}/messages?before=${first[0].seq}`)).json()).messages;
  const all = [...older, ...first].filter((m: { kind: string }) => m.kind === "text");
  expect(all.map((m: { body: string }) => m.body)).toEqual(Array.from({ length: 60 }, (_, i) => `pesan ${i}`));

  const since = (await (await u.api.get(`/api/rooms/${room}/messages?after=${first[10].seq}`)).json()).messages;
  expect(since[0].seq).toBe(first[11].seq);
});

test("read receipts: markers move forward to the message read, never back", async () => {
  const a = await newUser("rda");
  const b = await newUser("rdb");
  const c = await newUser("rdc");
  const room = await createRoom(a.api, "Tanda baca", true, [b.id, c.id]);
  const post = async (api: typeof a.api, body: string) =>
    (await (await api.post(`/api/rooms/${room}/messages`, { data: { kind: "text", body } })).json()).message;
  const readsOf = async (api: typeof a.api) =>
    (await (await api.get(`/api/rooms/${room}/read`)).json()).reads as { userId: string; lastReadAt: string }[];

  const first = await post(a.api, "satu");
  const second = await post(a.api, "dua");

  // The sender sees the others' markers, not their own.
  let reads = await readsOf(a.api);
  expect(reads.map((r) => r.userId).sort()).toEqual([b.id, c.id].sort());
  expect(reads.every((r) => r.lastReadAt < first.createdAt)).toBe(true);

  // B read up to the first message only: the second stays unread for B.
  expect((await b.api.post(`/api/rooms/${room}/read`, { data: { seq: first.seq } })).ok()).toBe(true);
  reads = await readsOf(a.api);
  const bAt = reads.find((r) => r.userId === b.id)!.lastReadAt;
  expect(bAt >= first.createdAt && bAt < second.createdAt).toBe(true);
  const unreadForB = (await (await b.api.get("/api/rooms")).json()).rooms.find((r: { id: string }) => r.id === room).unread;
  expect(unreadForB).toBe(1);

  // A marker for an older message does not move it back; no body means "up to now".
  await b.api.post(`/api/rooms/${room}/read`, { data: { seq: first.seq } });
  await c.api.post(`/api/rooms/${room}/read`);
  reads = await readsOf(a.api);
  expect(reads.find((r) => r.userId === b.id)!.lastReadAt).toBe(bAt);
  expect(reads.find((r) => r.userId === c.id)!.lastReadAt >= second.createdAt).toBe(true);

  // Writing in the room counts as having read it.
  await post(b.api, "oke");
  reads = await readsOf(a.api);
  expect(reads.find((r) => r.userId === b.id)!.lastReadAt >= second.createdAt).toBe(true);

  // Only members see the markers; a bad body is refused.
  const outsider = await newUser("rdx");
  expect((await outsider.api.get(`/api/rooms/${room}/read`)).status()).toBe(403);
  expect((await b.api.post(`/api/rooms/${room}/read`, { data: { seq: "x" } })).status()).toBe(400);
});
