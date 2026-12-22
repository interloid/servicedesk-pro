import { APP_ROUTES } from "./routes";

function normalizeBaseDomain(raw: string | undefined): string | null {
  const trimmed = raw?.trim().toLowerCase();
  if (!trimmed) return null;

  return trimmed
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "")
    .replace(/^\./, "");
}

export const PORTAL_BASE_DOMAIN = normalizeBaseDomain(
  process.env.NEXT_PUBLIC_APP_DOMAIN,
);

function stripPort(host: string): string {
  if (host.startsWith("[")) return host;
  return host.split(":")[0] ?? host;
}

export const PORTAL_BASE_HOSTNAME = stripPort(
  PORTAL_BASE_DOMAIN ?? "localhost",
);

export function isTrustedHost(
  host: string | null | undefined,
  siteUrl: string,
): boolean {
  if (!host) return false;

  const hostname = stripPort(host.trim().toLowerCase());
  if (!hostname) return false;

  let siteHostname: string;
  try {
    siteHostname = stripPort(new URL(siteUrl).host.toLowerCase());
  } catch {
    return false;
  }

  if (hostname === siteHostname) return true;
  if (hostname === PORTAL_BASE_HOSTNAME) return true;

  return (
    PORTAL_BASE_DOMAIN !== null && hostname.endsWith(`.${PORTAL_BASE_HOSTNAME}`)
  );
}

const IPV4_LITERAL = /^\d{1,3}(\.\d{1,3}){3}$/;

const SUBDOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const RESERVED_LABELS = new Set([
  "www",
  "app",
  "api",
  "admin",
  "auth",
  "static",
  "assets",
  "cdn",
  "mail",
  "login",
  "signup",
  "setup",
  "contact-sales",
  "forgot-password",
  "reset-password",
  "tickets",
  "views",
  "customers",
  "reports",
  "settings",
  "account",
  "billing",
  "plans",
  "payment",
  "sla",
  "kb",
  "macros",
  "unauthorized",
  // The customer portal lives at /{slug}/portal, so stripTenantPrefix reads the
  // first segment as the tenant and `portal` as its route. A workspace with this
  // slug takes /portal/requests for its own ticket queue, and its actual portal
  // is only reachable at /portal/portal/requests -- and for a customer session
  // that first reading sends the proxy down the staff branch and bounces them.
  // Mirrored in the database by provision_tenant's reserved check, because that
  // function is what actually creates the slug.
  "portal",
  // The platform admin console lives at /platform, outside any workspace.
  "platform",
  // Where the proxy sends tenant traffic during maintenance.
  "maintenance",
  // Where the proxy sends a blocked workspace's traffic.
  "blocked",
  // The staff home screen, /{slug}/home.
  "home",
  // The public case study, /case-study (MARKETING_PATHS).
  "case-study",
  // The public privacy notice and terms, /privacy and /terms (MARKETING_PATHS).
  "privacy",
  "terms",
]);

export const IS_LOCAL_HOST = PORTAL_BASE_HOSTNAME === "localhost";
// Hosting providers' shared domains: their subdomains are other people's apps,
// so a workspace can't have one there.
export const IS_PLATFORM_APP_DOMAIN =
  PORTAL_BASE_HOSTNAME.endsWith(".vercel.app") ||
  PORTAL_BASE_HOSTNAME.endsWith(".herokuapp.com");

export const SUBDOMAIN_ROUTING_AVAILABLE =
  !IS_LOCAL_HOST &&
  !IS_PLATFORM_APP_DOMAIN &&
  !IPV4_LITERAL.test(PORTAL_BASE_HOSTNAME) &&
  !PORTAL_BASE_HOSTNAME.startsWith("[");

export const CAN_SHARE_SUBDOMAIN_COOKIES =
  SUBDOMAIN_ROUTING_AVAILABLE &&
  PORTAL_BASE_HOSTNAME.includes(".") &&
  !PORTAL_BASE_HOSTNAME.endsWith(".localhost");

export const AUTH_COOKIE_DOMAIN = CAN_SHARE_SUBDOMAIN_COOKIES
  ? `.${PORTAL_BASE_HOSTNAME}`
  : undefined;

function isValidTenantLabel(label: string): boolean {
  return !RESERVED_LABELS.has(label) && SUBDOMAIN_LABEL.test(label);
}

export function tenantLabelFromHost(
  host: string | null | undefined,
): string | null {
  if (!host || !SUBDOMAIN_ROUTING_AVAILABLE) {
    return null;
  }

  const trimmed = stripPort(host.trim().toLowerCase());

  if (!trimmed) {
    return null;
  }

  const base = PORTAL_BASE_HOSTNAME;

  if (trimmed === base || trimmed === `www.${base}`) {
    return null;
  }

  if (trimmed.endsWith(`.${base}`)) {
    const label = trimmed.slice(0, trimmed.length - base.length - 1);

    return isValidTenantLabel(label) ? label : null;
  }

  return null;
}

function normalizePath(path: string): string {
  if (!path) return "/";

  return path.startsWith("/") ? path : `/${path}`;
}

export const TENANT_ROUTES = {
  HOME: "/home",
  TICKETS: "/tickets",
  VIEWS: "/views",
  CUSTOMERS: "/customers",
  KNOWLEDGE_BASE: "/kb",
  MACROS: "/macros",
  SLA: "/sla",
  REPORTS: "/reports",

  LOGIN: "/login",
  FORGOT_PASSWORD: "/forgot-password",
  RESET_PASSWORD: "/reset-password",

  SETTINGS: {
    GENERAL: "/settings/general",
    TEAM: "/settings/team",
    PORTAL: "/settings/customer-portal",
    BRANDING: "/settings/branding",
    CHANNELS: "/settings/channels",
    INTEGRATIONS: "/settings/integrations",
    SECURITY: "/settings/security",
    DATA: "/settings/data",
    NOTIFICATIONS: "/settings/notifications",
    AUDIT: "/settings/audit",
  },

  ACCOUNT: {
    BILLING: "/account/billing",
    PLANS: "/account/plans",
  },

  SUPPORT: {
    HOME: "/support",
    NEW: "/support/new",
    REQUESTS: "/support/requests",
  },
} as const;

/** Where staff land: the home screen, which says what needs attention now. */
export const DEFAULT_TENANT_PATH = TENANT_ROUTES.HOME;

/**
 * The staff routes that have a page today. TENANT_ROUTES also reserves paths
 * for features still to come (macros, several settings
 * screens); the sidebar shows only these, so it never links to a 404.
 * tenancy.test.ts checks every entry against src/app.
 */
export const SHIPPED_TENANT_ROUTES: ReadonlySet<string> = new Set<string>([
  TENANT_ROUTES.HOME,
  TENANT_ROUTES.TICKETS,
  TENANT_ROUTES.VIEWS,
  TENANT_ROUTES.CUSTOMERS,
  TENANT_ROUTES.KNOWLEDGE_BASE,
  TENANT_ROUTES.SLA,
  TENANT_ROUTES.REPORTS,
  TENANT_ROUTES.SETTINGS.TEAM,
  TENANT_ROUTES.SETTINGS.BRANDING,
  TENANT_ROUTES.SETTINGS.CHANNELS,
  TENANT_ROUTES.SETTINGS.NOTIFICATIONS,
  TENANT_ROUTES.SETTINGS.AUDIT,
  TENANT_ROUTES.ACCOUNT.BILLING,
  TENANT_ROUTES.ACCOUNT.PLANS,
  TENANT_ROUTES.SUPPORT.HOME,
]);

const BILLING_ADMIN_ROUTE_PREFIXES = [
  TENANT_ROUTES.ACCOUNT.BILLING,
  TENANT_ROUTES.ACCOUNT.PLANS,
];

export function defaultTenantLanding(role: string | null | undefined): string {
  // A customer has no agent dashboard: their workspace is its support portal.
  if (role === "customer") {
    return PORTAL_PATH_PREFIX;
  }

  if (role === "billing_admin") {
    return TENANT_ROUTES.ACCOUNT.BILLING;
  }

  return DEFAULT_TENANT_PATH;
}

/**
 * The roles that may hold the agent dashboard. `customer` is a membership role
 * like any other, so a portal customer's session looks like a member session
 * everywhere a role is compared -- this is the single place that draws the
 * line. platform_admin is not a tenant role and never reaches the shell.
 */
const STAFF_ROLES = new Set<string>([
  "tenant_admin",
  "manager",
  "agent",
  "billing_admin",
]);

export function isStaffRole(role: string | null | undefined): boolean {
  return typeof role === "string" && STAFF_ROLES.has(role);
}

export function isTenantRouteAllowed(
  role: string | null | undefined,
  tenantRelativePath: string,
): boolean {
  if (role !== "billing_admin" && role !== "customer") {
    return true;
  }

  const rest = normalizePath(tenantRelativePath);

  // A customer may sign in (and so replace their session with a team one) or
  // use the portal; every agent-app route sends them to the portal instead.
  if (role === "customer") {
    return TENANT_PUBLIC_PATHS.has(rest) || isPortalPath(rest);
  }

  // Sign-in and password pages belong to everyone. An invited Billing Admin has
  // a session the moment they open their link, so without this they are sent
  // to the billing page before they can ever set a password.
  if (TENANT_PUBLIC_PATHS.has(rest)) {
    return true;
  }

  return BILLING_ADMIN_ROUTE_PREFIXES.some(
    (prefix) => rest === prefix || rest.startsWith(`${prefix}/`),
  );
}

export const TENANT_PUBLIC_PATHS = new Set<string>([
  TENANT_ROUTES.LOGIN,
  TENANT_ROUTES.FORGOT_PASSWORD,
  TENANT_ROUTES.RESET_PASSWORD,
]);

const SESSION_TOLERANT_PATHS = new Set<string>([TENANT_ROUTES.RESET_PASSWORD]);

export const CENTRAL_PATHS = new Set<string>([
  APP_ROUTES.SETUP,
  APP_ROUTES.LOGIN,
  // Reachable without a staff session, and deliberately outside every tenant:
  // it is where a customer is sent instead of the dashboard.
  APP_ROUTES.UNAUTHORIZED,
  APP_ROUTES.MAINTENANCE,
  APP_ROUTES.BLOCKED,
]);

/**
 * Public marketing pages beside the landing page. Unlike CENTRAL_PATHS, a
 * signed-in visitor is not sent to their workspace: anyone may read them.
 */
export const MARKETING_PATHS = new Set<string>([
  APP_ROUTES.CASE_STUDY,
  APP_ROUTES.PRIVACY,
  APP_ROUTES.TERMS,
]);

export function isMarketingPath(pathname: string): boolean {
  return MARKETING_PATHS.has(pathname);
}

const CENTRAL_APP_FORM_PATHS = new Set<string>([
  APP_ROUTES.FORGOT_PASSWORD,
  APP_ROUTES.RESET_PASSWORD,
]);

export function isCentralAppPath(pathname: string): boolean {
  return (
    isCentralPath(pathname) ||
    CENTRAL_APP_FORM_PATHS.has(pathname) ||
    isMarketingPath(pathname)
  );
}

export const TENANT_HINT_COOKIE = "sd_tenant";

export const TENANT_HINT_MAX_AGE = 60 * 60 * 24 * 30;

export function isValidTenantSlug(
  slug: string | undefined | null,
): slug is string {
  return (
    typeof slug === "string" &&
    SUBDOMAIN_LABEL.test(slug.toLowerCase()) &&
    !RESERVED_LABELS.has(slug.toLowerCase())
  );
}

export function isInfrastructurePath(pathname: string): boolean {
  return (
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico"
  );
}

export function isTenantPublicPath(tenantRelativePath: string): boolean {
  return TENANT_PUBLIC_PATHS.has(tenantRelativePath);
}

/**
 * The customer portal (/{slug}/portal/*) runs its own sign-in and guards every
 * screen with getPortalIdentity, scoped to the tenant in the URL. None of the
 * agent-app rules apply to it: its visitors have no agent session, and a
 * customer's session may belong to another tenant's portal.
 */
export const PORTAL_PATH_PREFIX = "/portal";

export function isPortalPath(tenantRelativePath: string): boolean {
  return (
    tenantRelativePath === PORTAL_PATH_PREFIX ||
    tenantRelativePath.startsWith(`${PORTAL_PATH_PREFIX}/`)
  );
}

export function allowsExistingSession(tenantRelativePath: string): boolean {
  return SESSION_TOLERANT_PATHS.has(tenantRelativePath);
}

export function isCentralPath(pathname: string): boolean {
  return CENTRAL_PATHS.has(pathname);
}

export function isSafeInternalPath(
  path: string | null | undefined,
): path is string {
  // Browsers treat a backslash as a slash, so /\\evil.com leaves this site. Control
  // characters are dropped by URL parsing, which can have the same effect.
  return Boolean(
    path &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !/[\\\u0000-\u001f]/.test(path),
  );
}

export function sessionTenantDestination(
  sessionSlug: string,
  tenantRelativeRest?: string,
  role?: string | null,
): string {
  const rest = normalizePath(tenantRelativeRest ?? "/");

  const target =
    rest === "/"
      ? defaultTenantLanding(role)
      : isTenantRouteAllowed(role, rest)
        ? rest
        : defaultTenantLanding(role);

  return tenantPath(sessionSlug, target);
}

export function tenantPath(slug: string, path = "/"): string {
  return `/${encodeURIComponent(slug)}${normalizePath(path)}`;
}

export function tenantLoginPath(slug: string, next?: string | null): string {
  const base = tenantPath(slug, TENANT_ROUTES.LOGIN);

  if (!next || next === "/") {
    return base;
  }

  return `${base}?next=${encodeURIComponent(next)}`;
}

const TENANT_PATH_PATTERN = new RegExp("^/([^/]+)(/.*)?$");

export function stripTenantPrefix(
  pathname: string,
): { slug: string; rest: string } | null {
  if (isCentralAppPath(pathname) || isInfrastructurePath(pathname)) {
    return null;
  }

  const match = TENANT_PATH_PATTERN.exec(pathname);

  if (!match || !match[1]) {
    return null;
  }

  const slug = decodeURIComponent(match[1]);

  if (!isValidTenantSlug(slug)) {
    return null;
  }

  return {
    slug,
    rest: match[2] || "/",
  };
}

export function landingUrlForSlug(
  slug: string,
  path: string = DEFAULT_TENANT_PATH,
): string {
  return tenantPath(slug, normalizePath(path));
}

export function withTenantPrefix(slug: string, pathname: string): string {
  if (stripTenantPrefix(pathname) || isCentralPath(pathname)) {
    return pathname;
  }

  return tenantPath(slug, pathname);
}
