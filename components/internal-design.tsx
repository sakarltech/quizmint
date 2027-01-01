"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Trophy,
  UserRound,
  CircleHelp,
  Sparkles,
  Menu,
  X,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Activity,
  Users,
} from "lucide-react";

export default function InternalDesign({
  children,
}: {
  children: React.ReactNode;
}) {
  const path = usePathname() || "/",
    [open, setOpen] = useState(false),
    [admin, setAdmin] = useState(false),
    toggle = useRef<HTMLButtonElement>(null);
  const workspace = [
    "/teacher",
    "/dashboard",
    "/surveys",
    "/admin",
    "/admin/health",
    "/admin/users",
    "/profile",
    "/help",
    "/arena",
  ].includes(path);
  useEffect(() => {
    setOpen(false);
    setAdmin(
      path.startsWith("/admin") ||
        (path === "/arena" &&
          new URLSearchParams(location.search).get("admin") === "1") ||
        (path === "/surveys" &&
          new URLSearchParams(location.search).get("admin") === "1"),
    );
  }, [path]);
  function close() {
    setOpen(false);
    toggle.current?.focus();
  }
  function goBack() {
    let internalReferrer = false;
    try {
      internalReferrer =
        !!document.referrer &&
        new URL(document.referrer).origin === location.origin;
    } catch {}
    if (internalReferrer && window.history.length > 1) {
      window.history.back();
      return;
    }
    const parts = path.split("/").filter(Boolean);
    const parent =
      parts.length > 2
        ? "/" + parts.slice(0, -1).join("/")
        : parts[0] === "arena" && parts.length === 2
          ? "/arena"
          : path === "/forgot-password" || path === "/reset-password"
            ? "/login"
            : path === "/admin/health"
              ? "/admin"
              : "/";
    window.location.assign(parent);
  }
  if (path === "/") return <>{children}</>;
  const library = admin ? "/admin" : "/teacher";
  const links = [
    {
      href: "/library",
      label: "Shared quiz library",
      icon: BookOpen,
      active: path === "/library",
    },
    ...(admin
      ? [
          {
            href: "/admin/users",
            label: "Creator accounts",
            icon: Users,
            active: path === "/admin/users",
          },
          {
            href: "/admin/health",
            label: "Health & costs",
            icon: Activity,
            active: path === "/admin/health",
          },
        ]
      : []),
    {
      href: library,
      label: admin ? "Admin dashboard" : "Dashboard",
      icon: LayoutDashboard,
      active: path === "/teacher" || path === "/dashboard" || path === "/admin",
    },
    {
      href: library + "?studio=create",
      label: "Create a quiz",
      icon: FileText,
      active: false,
    },
    {
      href: "/surveys" + (admin ? "?admin=1" : ""),
      label: "Surveys",
      icon: FileText,
      active: path === "/surveys",
    },
    {
      href: "/arena" + (admin ? "?admin=1" : ""),
      label: "Arena competitions",
      icon: Trophy,
      active: path === "/arena",
    },
    ...(!admin
      ? [
          {
            href: "/profile",
            label: "My profile",
            icon: UserRound,
            active: path === "/profile",
          },
        ]
      : []),
    {
      href: "/pricing",
      label: "Upgrade",
      icon: Sparkles,
      active: path === "/pricing",
    },
    {
      href: "/help",
      label: "Help centre",
      icon: CircleHelp,
      active: path === "/help",
    },
  ];
  return (
    <div
      className={"qm-interior" + (workspace ? " qm-workspace" : "")}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) close();
      }}
    >
      <nav className="qm-home-return" aria-label="Page navigation">
        <button type="button" onClick={goBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back</span>
        </button>
        <a href="/">Home</a>
      </nav>
      {workspace && (
        <>
          <button
            ref={toggle}
            type="button"
            className="qm-sidebar-toggle"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-controls="qm-workspace-menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
          {open && (
            <button
              type="button"
              className="qm-sidebar-backdrop"
              onClick={close}
              aria-label="Close navigation"
            />
          )}
          <aside
            id="qm-workspace-menu"
            className={"qm-sidebar" + (open ? " is-open" : "")}
            aria-label="Workspace navigation"
          >
            <span className="qm-sidebar-label">
              {admin ? "ADMIN WORKSPACE" : "YOUR CREATOR SPACE"}
            </span>
            <nav>
              {links.map(({ href, label, icon: Icon, active }) => (
                <a
                  href={href}
                  key={label}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <Icon size={19} aria-hidden="true" />
                  <span>{label}</span>
                </a>
              ))}
            </nav>
            <div className="qm-studio-note">
              <Sparkles size={22} aria-hidden="true" />
              <strong>A little AI magic</strong>
              <p>
                Turn a topic or source into a draft. Review it, then make it
                yours.
              </p>
              <a href={library + "?studio=ai"}>
                Open question studio <ArrowRight size={16} />
              </a>
            </div>
            <div className="qm-sidebar-legal">
              <a href="/terms">Terms</a>
              <a href="/privacy">Privacy</a>
            </div>
          </aside>
        </>
      )}
      {children}
    </div>
  );
}
