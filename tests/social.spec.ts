import { expect, test } from "@playwright/test";
import { createRoom, newUser } from "./helpers";

type Msg = { id: string; replyTo: { id: string; body: string | null } | null; reactions: { emoji: string; users: { id: string }[] }[] };

test("replies quote a message from the same room only", async () => {
  const a = await newUser("rep");
  const roomA = await createRoom(a.api, "Satu");
  const roomB = await createRoom(a.api, "Dua");
  const post = async (room: string, data: Record<string, unknown>) =>
    a.api.post(`/api/rooms/${room}/messages`, { data: { kind: "text", ...data } });

  const original: Msg = (await (await post(roomA, { body: "pertanyaan" })).json()).message;
  const reply: Msg = (await (await post(roomA, { body: "jawaban", replyToId: original.id })).json()).message;
  expect(reply.replyTo?.id).toBe(original.id);
  expect(reply.replyTo?.body).toBe("pertanyaan");

  // Quoting a message from another room is refused.
  expect((await post(roomB, { body: "silang", replyToId: original.id })).status()).toBe(400);

  // Deleting the original keeps the reply, without its quote.
  await a.api.delete(`/api/messages/${original.id}`);
  const { messages } = await (await a.api.get(`/api/rooms/${roomA}/messages`)).json();
  const kept = messages.find((m: Msg) => m.id === reply.id);
  expect(kept).toBeTruthy();
  expect(kept.replyTo === null || kept.replyTo.body === null).toBe(true);
});

test("reactions toggle per user, allow only the set emoji, and need membership", async () => {
  const a = await newUser("rea");
  const b = await newUser("reb");
  const outsider = await newUser("reo");
  const room = await createRoom(a.api, "Reaksi", true, [b.id]);
  const msg: Msg = (await (await a.api.post(`/api/rooms/${room}/messages`, { data: { kind: "text", body: "mantap" } })).json()).message;
  const react = (api: typeof a.api, emoji: string) => api.post(`/api/messages/${msg.id}/reactions`, { data: { emoji } });

  let res = await (await react(a.api, "👍")).json();
  res = await (await react(b.api, "👍")).json();
  expect(res.reactions).toHaveLength(1);
  expect(res.reactions[0].users.map((u: { id: string }) => u.id).sort()).toEqual([a.id, b.id].sort());

  res = await (await react(a.api, "👍")).json();
  expect(res.reactions[0].users.map((u: { id: string }) => u.id)).toEqual([b.id]);

  expect((await react(a.api, "💩")).status()).toBe(400);
  expect((await react(outsider.api, "👍")).status()).toBe(403);

  const { messages } = await (await a.api.get(`/api/rooms/${room}/messages`)).json();
  expect(messages.find((m: Msg) => m.id === msg.id).reactions[0].emoji).toBe("👍");
});

test("notification level per room and status are saved", async () => {
  const a = await newUser("not");
  const room = await createRoom(a.api, "Bising");

  const rooms = async () => (await (await a.api.get("/api/rooms")).json()).rooms as { id: string; notify: string }[];
  expect((await rooms()).find((r) => r.id === room)?.notify).toBe("mention");
  expect((await a.api.put(`/api/rooms/${room}/notify`, { data: { notify: "none" } })).ok()).toBe(true);
  expect((await rooms()).find((r) => r.id === room)?.notify).toBe("none");
  expect((await a.api.put(`/api/rooms/${room}/notify`, { data: { notify: "loud" } })).status()).toBe(400);

  expect((await a.api.patch("/api/me/status", { data: { statusText: "Rapat sampai 14.00", dnd: true } })).ok()).toBe(true);
  expect(await (await a.api.get("/api/me/status")).json()).toEqual({ statusText: "Rapat sampai 14.00", dnd: true });
  expect((await a.api.patch("/api/me/status", { data: { statusText: "x".repeat(81) } })).status()).toBe(400);
});

test("push subscriptions belong to the signed-in user", async () => {
  const a = await newUser("psh");
  const sub = { endpoint: `https://push.example.test/${a.username}`, keys: { p256dh: "BEl6", auth: "c2Vj" } };
  expect((await a.api.get("/api/push/subscription")).ok()).toBe(true);
  expect((await a.api.post("/api/push/subscription", { data: sub })).status()).toBe(201);
  expect((await a.api.post("/api/push/subscription", { data: { endpoint: "nope" } })).status()).toBe(400);
  expect((await a.api.delete("/api/push/subscription", { data: { endpoint: sub.endpoint } })).ok()).toBe(true);
});
