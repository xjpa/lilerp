import { requireUser } from "@/features/auth/session";
import { can, roleLabels } from "@/features/auth/permissions";
import { SignOut } from "@/features/auth/auth-controls";
import Link from "next/link";

export async function Shell({ children, section = "Projects" }: { children: React.ReactNode; section?: string }) {
  const user = await requireUser();
  return <div className="app-shell">
    <aside className="sidebar">
      <Link href="/" className="brand"><span className="brand-mark">L</span> lil<span className="brand-light">erp</span><span className="brand-dot">.</span></Link>
      <div className="company"><span className="company-avatar">NC</span><div><strong>Narra Construction</strong><span>Learning company · PHP</span></div></div>
      <p className="nav-heading">WORKSPACE</p>
      <nav aria-label="Main navigation">
        <Link className={`nav-item ${section === "Projects" ? "selected" : ""}`} href="/"><span aria-hidden="true">▦</span> Projects</Link>
        <Link className={`nav-item ${section === "Shared records" ? "selected" : ""}`} href="/records"><span aria-hidden="true">☷</span> Shared records</Link>
        {can(user.role, "viewHistory") && <Link className={`nav-item ${section === "History" ? "selected" : ""}`} href="/history"><span aria-hidden="true">≡</span> History</Link>}
        <Link className={`nav-item ${section === "Purchasing" ? "selected" : ""}`} href="/purchasing"><span aria-hidden="true">↗</span> Purchasing</Link>
        {["Inventory", "Accounting", "Labor", "Customer billing"].map((name, i) => <div className="nav-item upcoming" key={name}><span aria-hidden="true">{["▤", "≡", "♧", "▧"][i]}</span>{name}<span className="soon">Later</span></div>)}
      </nav>
      <div className="sidebar-foot"><span className="live-dot"/> LOCAL LEARNING APP<p>One company. Connected records.</p></div>
    </aside>
    <div className="workspace"><header className="topbar"><span>Workspace <span className="breadcrumb-slash">/</span> <strong>{section}</strong></span><div className="flex items-center gap-3"><Link className="md:hidden" href="/purchasing">Purchasing</Link><Link className="md:hidden" href="/records">Shared records</Link>{can(user.role, "viewHistory") && <Link className="md:hidden" href="/history">History</Link>}<span>{roleLabels[user.role]}</span><SignOut /></div></header>{children}<footer className="page-footer">LilERP <span>Built to understand how a business works.</span></footer></div>
  </div>;
}
