import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/session";
import { ChatApp } from "@/components/chat/chat-app";
import { AppSkeleton } from "@/components/chat/app-skeleton";
import { APP_NAME } from "@/config/app";

export default function Home() {
  return (
    <Suspense fallback={<AppSkeleton appName={APP_NAME} />}>
      <AuthedApp />
    </Suspense>
  );
}

async function AuthedApp() {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  if (user.mustChangePassword) redirect("/ganti-password");
  return (
    <ChatApp
      appName={APP_NAME}
      isAdmin={user.role === "admin"}
      me={{ id: user.id, name: user.name, username: user.username ?? null, image: user.image ?? null }}
    />
  );
}
