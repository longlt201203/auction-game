import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-4 px-6 py-2">
          <Link href="/admin" className="font-semibold whitespace-nowrap">
            Mystery Box <span className="text-muted-foreground">Admin</span>
          </Link>
          <AdminNav />
          <Link href="/" className="ml-auto text-sm whitespace-nowrap text-muted-foreground hover:text-foreground">
            ← Lobby
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-6">{children}</main>
    </div>
  );
}
