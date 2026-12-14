import { useEffect, useId, useRef, useState } from "react";
import { LayoutDashboard, LogOut, Settings, Shield } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { navigateTo } from "@/lib/navigation";

const initialsOf = (name: string | null | undefined, email: string) =>
  (name?.trim() || email)
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

export const UserAvatar = ({ name, email, image, size = 32 }: { name: string | null; email: string; image: string | null; size?: number }) => {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  if (image && !broken) {
    return (
      <img
        src={image}
        alt=""
        style={style}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="rounded-full object-cover border border-border bg-muted shrink-0"
      />
    );
  }
  return (
    <span
      style={style}
      aria-hidden="true"
      className="rounded-full bg-primary/15 text-primary text-[11px] font-semibold flex items-center justify-center border border-primary/20 shrink-0"
    >
      {initialsOf(name, email)}
    </span>
  );
};

export const AccountMenu = ({ current }: { current: "dashboard" | "admin" | "settings" }) => {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  const itemClass =
    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-xl p-1 pr-1 sm:pr-2.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <UserAvatar name={user.name} email={user.email} image={user.image} />
        <span className="hidden sm:block max-w-[140px] truncate text-xs font-medium text-foreground">
          {user.name || user.email}
        </span>
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-border bg-card p-1.5 shadow-xl"
        >
          <div className="px-3 py-2.5 border-b border-border mb-1">
            <p className="truncate text-sm font-semibold text-foreground">{user.name || "Your account"}</p>
            <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
          </div>
          {user.isAdmin && current !== "admin" && (
            <button role="menuitem" className={itemClass} onClick={() => navigateTo("/admin")}>
              <Shield className="h-4 w-4 text-primary" /> Admin panel
            </button>
          )}
          {current !== "dashboard" && (
            <button role="menuitem" className={itemClass} onClick={() => navigateTo("/dashboard")}>
              <LayoutDashboard className="h-4 w-4 text-primary" /> My learning dashboard
            </button>
          )}
          {current !== "settings" && (
            <button role="menuitem" className={itemClass} onClick={() => navigateTo("/settings")}>
              <Settings className="h-4 w-4 text-primary" /> Settings &amp; your data
            </button>
          )}
          <div className="my-1 border-t border-border" />
          <button role="menuitem" className={itemClass} onClick={logout}>
            <LogOut className="h-4 w-4 text-muted-foreground" /> Log out
          </button>
        </div>
      )}

    </div>
  );
};
