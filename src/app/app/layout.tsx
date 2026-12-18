import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { NavLink } from "@/components/nav-link";
import { buttonQuiet, DemoNotice, Logo } from "@/components/ui";
import { isDemo } from "@/lib/env";
import { requireDashboard } from "@/lib/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { workspace } = await requireDashboard();
  const demo = isDemo();
  return (
    <div className="flex h-dvh flex-col">
      {demo && <DemoNotice />}
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-white px-4 py-2.5 sm:px-6">
        <Link href="/"><Logo /></Link>
        <nav aria-label="Dashboard" className="order-last flex w-full gap-1 sm:order-none sm:w-auto">
          <NavLink href="/app/inbox">Inbox</NavLink>
          <NavLink href="/app/knowledge">Knowledge</NavLink>
          <NavLink href="/app/install">Install</NavLink>
        </nav>
        <span className="ml-auto truncate text-sm text-muted">{workspace.name}</span>
        {!demo && <form action={signOut}><button className={buttonQuiet}>Sign out</button></form>}
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
