import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/session";
import { APP_NAME } from "@/config/app";
import { AdminApp } from "@/components/admin/admin-app";

export const metadata: Metadata = { title: "Admin" };

async function Gate() {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  if (user.mustChangePassword) redirect("/ganti-password");
  if (user.role !== "admin") redirect("/");
  return <AdminApp appName={APP_NAME} meId={user.id} />;
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="h-dvh bg-cream" aria-busy="true" />}>
      <Gate />
    </Suspense>
  );
}
