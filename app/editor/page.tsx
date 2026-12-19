import type { Metadata } from "next";
import { EditorApp } from "@/components/EditorApp";
import { isE2EAuthEnabled } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Editor · Store SDS", robots: { index: false } };

export default function EditorPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-4xl font-black uppercase leading-none tracking-tight">Editor</h1>
      <EditorApp clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ""} testAuth={isE2EAuthEnabled()} />
    </div>
  );
}
