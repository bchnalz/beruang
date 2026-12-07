"use client";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    headers: {
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...rest.headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (!res.ok) {
    let msg = "Permintaan gagal. Periksa koneksi lalu coba lagi.";
    let code: string | undefined;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
      code = data?.code;
    } catch {}
    if (res.status === 401) window.location.href = "/masuk";
    if (code === "must_change_password") window.location.href = "/ganti-password";
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}
