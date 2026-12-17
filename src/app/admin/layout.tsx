"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/admin/ui";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin", label: "Overview", icon: "overview" },
  { href: "/admin/orders", label: "Orders", icon: "orders" },
  { href: "/admin/transcripts", label: "AI quality", icon: "ai" },
  { href: "/admin/customers", label: "Customers", icon: "customers" },
  { href: "/admin/products", label: "Products", icon: "products" },
];
const STORE_APP = "https://wings-app-vertex.vercel.app/";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  if (pathname === "/admin/login") return <>{children}</>;

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
  }

  const small = "flex h-10 items-center gap-2.5 rounded-md px-3 text-sm text-white/75 hover:bg-white/10 hover:text-white";

  return (
    <div className="min-h-screen lg:pl-56">
      <div className="z-20 bg-brand-navy text-white lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-56 lg:flex-col">
        <div className="flex items-center justify-between px-4 py-3 lg:px-5 lg:py-5">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded bg-brand-red font-bold">W</span>
            <span className="font-semibold leading-tight">Wings Admin</span>
          </Link>
          <div className="flex lg:hidden">
            <a href={STORE_APP} target="_blank" rel="noreferrer" aria-label="Open store app" className={small}><Icon name="external" /></a>
            <button type="button" onClick={handleLogout} aria-label="Log out" className={small}><Icon name="logout" /></button>
          </div>
        </div>
        <nav aria-label="Main" className="no-scrollbar flex overflow-x-auto px-1.5 pb-2 sm:gap-1 lg:flex-1 lg:flex-col lg:px-3">
          {NAV.map((n) => {
            const active = n.href === "/admin" ? pathname === n.href : pathname.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined}
                className={`flex h-10 shrink-0 items-center gap-2.5 rounded-md px-2 text-[13px] outline-white sm:px-3 sm:text-sm -outline-offset-2 ${active ? "bg-white/15 font-medium text-white" : "text-white/75 hover:bg-white/10 hover:text-white"}`}>
                <Icon name={n.icon} className="hidden h-5 w-5 sm:block" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden border-t border-white/15 p-3 lg:block">
          <a href={STORE_APP} target="_blank" rel="noreferrer" className={small}><Icon name="external" /> Open store app</a>
          <button type="button" onClick={handleLogout} className={`${small} w-full`}><Icon name="logout" /> Log out</button>
        </div>
      </div>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
