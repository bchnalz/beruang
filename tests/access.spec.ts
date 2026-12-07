import { expect, test } from "@playwright/test";
import { createRoom, newUser } from "./helpers";
import { seedFile } from "./db";

test("non-members cannot read a private room or its files", async () => {
  const owner = await newUser("own");
  const outsider = await newUser("out");
  const room = await createRoom(owner.api, "Keuangan");
  const fileId = await seedFile(room, owner.id);

  expect((await outsider.api.get(`/api/rooms/${room}/messages`)).status()).toBe(403);
  expect((await outsider.api.get(`/api/rooms/${room}/files`)).status()).toBe(403);
  expect((await outsider.api.post(`/api/rooms/${room}/messages`, { data: { kind: "text", body: "x" } })).status()).toBe(403);
  expect((await outsider.api.post(`/api/rooms/${room}/join`)).status()).toBe(403);
  expect((await outsider.api.get(`/api/files/${fileId}/download`, { maxRedirects: 0 })).status()).toBe(403);
});

test("forwarding cannot be used to grab a file from a room you are not in", async () => {
  const owner = await newUser("own");
  const attacker = await newUser("atk");
  const secret = await createRoom(owner.api, "Rahasia");
  const fileId = await seedFile(secret, owner.id);
  const mine = await createRoom(attacker.api, "Punya saya");
  const other = await createRoom(attacker.api, "Punya saya 2");

  const res = await attacker.api.post(`/api/files/${fileId}/forward`, {
    data: { fromRoomId: mine, targetRoomIds: [other] },
  });
  expect(res.status()).toBe(404);
  expect((await attacker.api.get(`/api/files/${fileId}/download`, { maxRedirects: 0 })).status()).toBe(403);
});

test("forwarding to a room you are not in is refused", async () => {
  const a = await newUser("a");
  const b = await newUser("b");
  const roomA = await createRoom(a.api, "A");
  const roomB = await createRoom(b.api, "B");
  const fileId = await seedFile(roomA, a.id);
  const res = await a.api.post(`/api/files/${fileId}/forward`, { data: { fromRoomId: roomA, targetRoomIds: [roomB] } });
  expect(res.status()).toBe(403);
});

test("a legitimate forward reaches every target room in one go", async () => {
  const a = await newUser("fw");
  const src = await createRoom(a.api, "Sumber");
  const t1 = await createRoom(a.api, "Tujuan 1");
  const t2 = await createRoom(a.api, "Tujuan 2");
  const fileId = await seedFile(src, a.id);
  const res = await a.api.post(`/api/files/${fileId}/forward`, {
    data: { fromRoomId: src, targetRoomIds: [t1, t2], note: "tolong cek" },
  });
  expect((await res.json()).count).toBe(2);
  for (const room of [t1, t2]) {
    const { messages } = await (await a.api.get(`/api/rooms/${room}/messages`)).json();
    expect(messages.at(-1).file.id).toBe(fileId);
    expect(messages.at(-1).forwardedFrom.id).toBe(src);
  }
});

test("removed members lose access to the room's files", async () => {
  const owner = await newUser("own");
  const member = await newUser("mem");
  const room = await createRoom(owner.api, "Proyek", true, [member.id]);
  const fileId = await seedFile(room, owner.id);
  expect((await member.api.get(`/api/rooms/${room}/files`)).status()).toBe(200);

  expect((await member.api.delete(`/api/rooms/${room}/members/${owner.id}`)).status()).toBe(403);
  expect((await owner.api.delete(`/api/rooms/${room}/members/${member.id}`)).ok()).toBe(true);
  expect((await member.api.get(`/api/rooms/${room}/files`)).status()).toBe(403);
  expect((await member.api.get(`/api/files/${fileId}/download`, { maxRedirects: 0 })).status()).toBe(403);
});

test("nobody can add a third person to a DM", async () => {
  const a = await newUser("dma");
  const b = await newUser("dmb");
  const spy = await newUser("spy");
  const { roomId } = await (await a.api.post("/api/direct", { data: { userId: b.id } })).json();
  expect((await a.api.post(`/api/rooms/${roomId}/members`, { data: { userIds: [spy.id] } })).status()).toBe(400);
  expect((await a.api.patch(`/api/rooms/${roomId}/members/${b.id}`, { data: { role: "member" } })).status()).toBe(400);
  expect((await spy.api.get(`/api/rooms/${roomId}/messages`)).status()).toBe(403);
});

test("a room admin cannot make themselves owner or demote the owner", async () => {
  const owner = await newUser("own");
  const mod = await newUser("mod");
  const room = await createRoom(owner.api, "Bangsal", true, [mod.id]);
  expect((await owner.api.patch(`/api/rooms/${room}/members/${mod.id}`, { data: { role: "admin" } })).ok()).toBe(true);
  expect((await mod.api.patch(`/api/rooms/${room}/members/${mod.id}`, { data: { role: "owner" } })).status()).toBe(403);
  expect((await mod.api.patch(`/api/rooms/${room}/members/${owner.id}`, { data: { role: "member" } })).status()).toBe(403);
  expect((await owner.api.patch(`/api/rooms/${room}/members/${mod.id}`, { data: { role: "owner" } })).ok()).toBe(true);
});

test("a write from another site is refused", async () => {
  const u = await newUser("csrf");
  const room = await createRoom(u.api, "Ruang");
  const res = await u.api.post(`/api/rooms/${room}/messages`, {
    data: { kind: "text", body: "halo" },
    headers: { origin: "https://evil.example" },
  });
  expect(res.status()).toBe(403);
});
