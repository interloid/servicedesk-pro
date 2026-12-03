/** What a workspace blocked over failed payments can still open, to pay. */
export function isBillingPath(tenantRelativePath: string): boolean {
  return ["/account/billing", "/account/plans"].some(
    (prefix) =>
      tenantRelativePath === prefix ||
      tenantRelativePath.startsWith(`${prefix}/`),
  );
}
