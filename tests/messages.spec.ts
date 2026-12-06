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
