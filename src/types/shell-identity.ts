import type { DateSettings } from "@/lib/datetime";

export type ShellIdentity = {
  org: {
    id: string;
    name: string;
    initial: string;
    planSummary: string;
    /** The plan's display name, e.g. "Free" or "Pro". */
    planName: string;
    /** Whether the plan turns on the Audit log (features_json.audit_logs). */
    auditLogs: boolean;
    /** How the workspace writes dates: its locale and time zone. */
    dateSettings: DateSettings;
  };

  user: {
    id: string;
    name: string;
    email: string;
    initials: string;
    avatarUrl?: string;
    role: string;
    /** The login token still carries an older role than the live membership. */
    tokenRoleStale: boolean;
    /** Platform support's email while support is signed in as this user. */
    impersonatedBy: string | null;
  };
};
