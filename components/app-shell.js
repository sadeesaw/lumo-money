"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "../lib/supabase/client";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/transactions", label: "Transactions" },
  { href: "/approvals", label: "Approval Requests" },
  { href: "/banks", label: "Banks & Templates" },
  { href: "/categories", label: "Categories & Rules" },
];

export default function AppShell({ children }) {
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [initial, setInitial] = useState("U");

  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    localStorage.removeItem("lumo-theme");

    if (pathname !== "/login") {
      supabase.auth.getUser().then(({ data }) => {
        const email = data.user?.email || "";
        setInitial(email ? email[0].toUpperCase() : "U");
      });
    }
  }, [pathname, supabase]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  if (pathname === "/login") return children;


  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <>
      <header className="lumo-header">
        <div className="lumo-header-inner">
          <button
            type="button"
            className="lumo-menu-button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            aria-expanded={drawerOpen}
          >
            <span /><span /><span />
          </button>

          <Link href="/" className="lumo-logo-frame" aria-label="Lumo Money dashboard">
            <Image src="/lumo-money-logo.png" alt="Lumo Money" width={180} height={52} priority className="lumo-logo-image" />
          </Link>

          <div className="lumo-header-actions">
            <div className="lumo-avatar" aria-label="Your profile">{initial}</div>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <div className="lumo-drawer-layer">
          <button type="button" className="lumo-drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-label="Close navigation" />
          <aside className="lumo-drawer" aria-label="Navigation menu">
            <div className="lumo-drawer-top">
              <Link href="/" className="lumo-logo-frame">
                <Image src="/lumo-money-logo.png" alt="Lumo Money" width={160} height={46} />
              </Link>
              <button type="button" className="lumo-icon-button" onClick={() => setDrawerOpen(false)} aria-label="Close menu">×</button>
            </div>
            <p className="lumo-drawer-tagline">Simplified Finances</p>
            <nav className="lumo-mobile-nav">
              {links.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={pathname === item.href ? "lumo-mobile-link active" : "lumo-mobile-link"}
                >
                  {item.label}<span aria-hidden="true">›</span>
                </Link>
              ))}
            </nav>
            <button type="button" className="lumo-drawer-signout" onClick={signOut}>Sign Out</button>
          </aside>
        </div>
      )}

      <div className="lumo-page-content">{children}</div>
    </>
  );
}
