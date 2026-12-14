import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LayoutDashboard, LogOut, MonitorSmartphone, Shield, Trash2, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { API_BASE_URL } from "@/lib/api";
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

/** "Delete my account" confirmation: the user must type DELETE. */
const DeleteAccountDialog = ({ onClose }: { onClose: () => void }) => {
  const [typed, setTyped] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const { clearLocalSession } = useAuth();
  const { toast } = useToast();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isDeleting) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, isDeleting]);

  const confirmDelete = async () => {
    setIsDeleting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/user/account`, {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      if (!res.ok) throw new Error("delete failed");
      clearLocalSession();
      toast({ title: "Account deleted", description: "Your account and all of its data have been removed." });
      navigateTo("/", { replace: true });
    } catch {
      setIsDeleting(false);
      toast({ variant: "destructive", title: "Couldn't delete your account", description: "Please try again." });
    }
  };

  // Portalled to <body>: the sticky header's backdrop blur would otherwise become the containing
  // block for this fixed overlay and pin it to the top of the page.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={() => !isDeleting && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl"
      >
        <button
          onClick={onClose}
          disabled={isDeleting}
          aria-label="Close"
          className="absolute right-3 top-3 rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
        <h2 id={titleId} className="font-poppins text-lg font-bold text-foreground">
          Delete your account?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          This permanently deletes your search history, saved library, preferences and recommendations. It can't be
          undone. You can sign up again later, but you'll start from scratch.
        </p>
        <label className="mt-5 block text-xs font-medium text-foreground" htmlFor={`${titleId}-confirm`}>
          Type <span className="font-mono font-semibold">DELETE</span> to confirm
        </label>
        <input
          id={`${titleId}-confirm`}
          ref={inputRef}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isDeleting} className="rounded-xl">
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={confirmDelete}
            disabled={typed !== "DELETE" || isDeleting}
            className="rounded-xl gap-1.5"
          >
            {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Delete account
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/** Avatar button with the signed-in user's identity and account actions. */
export const AccountMenu = ({ current }: { current: "dashboard" | "admin" }) => {
  const { user, logout, clearLocalSession } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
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

  const signOutEverywhere = async () => {
    setOpen(false);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/logout-all`, { method: "POST", credentials: "include" });
      if (!res.ok) throw new Error("failed");
      clearLocalSession();
      toast({ title: "Signed out everywhere", description: "Every device signed in to your account has been signed out." });
      navigateTo("/login", { replace: true });
    } catch {
      toast({ variant: "destructive", title: "Couldn't sign out other devices", description: "Please try again." });
    }
  };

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
          <button role="menuitem" className={itemClass} onClick={signOutEverywhere}>
            <MonitorSmartphone className="h-4 w-4 text-muted-foreground" /> Sign out of all devices
          </button>
          <button
            role="menuitem"
            className={`${itemClass} text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10`}
            onClick={() => {
              setOpen(false);
              setShowDelete(true);
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete my account
          </button>
          <div className="my-1 border-t border-border" />
          <button role="menuitem" className={itemClass} onClick={logout}>
            <LogOut className="h-4 w-4 text-muted-foreground" /> Log out
          </button>
        </div>
      )}

      {showDelete && <DeleteAccountDialog onClose={() => setShowDelete(false)} />}
    </div>
  );
};
