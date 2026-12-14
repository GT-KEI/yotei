import Link from "next/link";
import { requireUser, isAdmin } from "@/lib/auth";
import { ROLES } from "@/lib/constants";
import { logout } from "@/app/actions/auth";
import { NavLinks } from "@/components/NavLinks";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  const links = [
    { href: "/", label: "スケジュール", icon: "calendar" },
    { href: "/todos", label: "ToDoリスト", icon: "todo" },
    { href: "/sites", label: "現場一覧", icon: "sites" },
    { href: "/arrangements", label: "未完了手配リスト", icon: "arrangements" },
    ...(isAdmin(u) ? [{ href: "/admin", label: "マスタ管理", icon: "admin" }] : []),
  ];
  return (
    <div className="shell">
      {/* Windows 11 の設定アプリ風：左にナビゲーション */}
      <aside className="sidebar">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true" />
          スケジュール管理
        </Link>
        <Link href="/account" className="me" title="アカウント">
          <span className="avatar" aria-hidden="true">{u.name.slice(0, 1)}</span>
          <span className="me-text">
            <b>{u.name}</b>
            <small>{ROLES[u.role]}</small>
          </span>
        </Link>
        <NavLinks links={links} />
        <form action={logout} className="logout"><button className="link">ログアウト</button></form>
      </aside>
      <main className="container">{children}</main>
    </div>
  );
}
