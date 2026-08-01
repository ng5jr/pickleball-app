import type { ReactNode } from "react";
import type { AdminSession } from "../lib/session";
import SignOutButton from "./SignOutButton";
import AdminNav, { type AdminNavSection } from "./AdminNav";
import styles from "../app/voyages/[id]/voyage-detail.module.css";
export default function AdminSectionShell({
  session,
  active,
  children,
}: {
  session: AdminSession;
  active: AdminNavSection;
  children: ReactNode;
}) {
  return (
    <div className={styles.app}>
      <aside>
        <div className={styles.logo}>
          <img
            src="/brand/rcyc-primary-reverse.png"
            alt="The Ritz-Carlton Yacht Collection"
          />
        </div>
        <div className={styles.product}>
          <span>ONBOARD OPERATIONS</span>
          <strong>Pickleball</strong>
        </div>
        <AdminNav active={active} activeClassName={styles.active} />
        <div className={styles.user}>
          <span>
            {session.displayName
              .split(" ")
              .map((p) => p[0])
              .join("")
              .slice(0, 2)}
          </span>
          <div>
            <b>{session.displayName}</b>
            <small>
              {session.role === "fleet_admin"
                ? "Fleet administrator"
                : "Yacht administrator"}
            </small>
          </div>
          <SignOutButton />
        </div>
      </aside>
      <div className={styles.workspace}>
        <header>
          <span>ADMINISTRATION</span>
          <div>
            <small>
              {session.role === "fleet_admin" ? "Fleet view" : "Yacht view"}
            </small>
          </div>
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}
