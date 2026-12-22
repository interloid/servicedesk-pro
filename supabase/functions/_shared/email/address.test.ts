import { describe, expect, it } from "vitest";

import { sameAddress, supportAlias } from "./address.ts";
import { isSupportEmail } from "./filtering.ts";

describe("supportAlias", () => {
  it("adds +servicedesk to the mailbox", () => {
    expect(supportAlias("k19049358@gmail.com")).toBe(
      "k19049358+servicedesk@gmail.com",
    );
  });

  it("normalizes case and replaces an existing +tag", () => {
    expect(supportAlias(" TKarthick550+old@Gmail.com ")).toBe(
      "tkarthick550+servicedesk@gmail.com",
    );
  });

  it("works for Google Workspace domains", () => {
    expect(supportAlias("help@acme.io")).toBe("help+servicedesk@acme.io");
  });

  it("files mail to the alias but not to the bare mailbox", () => {
    const integration = {
      connectedEmail: "k19049358@gmail.com",
      receivingEmail: supportAlias("k19049358@gmail.com"),
    };
    const mail = (to: string) => ({ to: [to], cc: [], deliveredTo: [] });

    expect(
      isSupportEmail(mail("k1904.9358+servicedesk@gmail.com"), integration),
    ).toBe(true);
    expect(isSupportEmail(mail("k19049358@gmail.com"), integration)).toBe(
      false,
    );
    expect(sameAddress(integration.receivingEmail, "k19049358@gmail.com")).toBe(
      false,
    );
  });
});
