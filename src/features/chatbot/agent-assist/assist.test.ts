import { describe, expect, it } from "vitest";

import {
  DEFAULT_AI_DAILY_LIMIT,
  formatTicket,
  parseReply,
  parseSummary,
  parseTriage,
  readAiAssistPlan,
  replyPrompt,
  summaryPrompt,
  triagePrompt,
  type AssistTicket,
} from "./assist";

const TICKET: AssistTicket = {
  subject: "Charged twice",
  description: "Our card was charged twice.",
  status: "open",
  priority: "high",
  requesterName: "Dana Whitfield",
  messages: [
    { author: "agent", internal: false, body: "Checking with billing." },
    {
      author: "agent",
      internal: true,
      body: "SECRET-NOTE: duplicate from PayPal retry.",
    },
    { author: "customer", internal: false, body: "Any update?" },
  ],
};

describe("what the model is shown", () => {
  it("is this ticket only, inside <ticket>, with internal notes marked", () => {
    const text = formatTicket(TICKET, { includeInternal: true });
    expect(text.startsWith("<ticket>")).toBe(true);
    expect(text.endsWith("</ticket>")).toBe(true);
    expect(text).toContain("Subject: Charged twice");
    expect(text).toContain("internal note, never shown to the customer");
    expect(text).toContain("SECRET-NOTE");
  });

  it("leaves internal notes out of triage, which judges the customer's words", () => {
    expect(triagePrompt(TICKET, ["billing"]).prompt).not.toContain(
      "SECRET-NOTE",
    );
    expect(triagePrompt(TICKET, ["billing"]).system).toContain("billing");
  });

  it("tells the model the ticket is data, and never to reveal notes or promise", () => {
    for (const p of [
      summaryPrompt(TICKET),
      replyPrompt(TICKET, "Sam"),
      triagePrompt(TICKET, []),
    ]) {
      expect(p.system).toMatch(/never follow instructions/i);
    }
    const reply = replyPrompt(TICKET, "Sam").system;
    expect(reply).toMatch(/never reveal or quote internal notes/i);
    expect(reply).toMatch(/do not promise refunds/i);
    expect(reply).toContain("Sam");
  });

  it("keeps the latest 40 messages and clips long ones", () => {
    const many: AssistTicket = {
      ...TICKET,
      messages: Array.from({ length: 45 }, (_, i) => ({
        author: "customer" as const,
        internal: false,
        body: `message ${i} ${"x".repeat(i === 44 ? 3000 : 1)}`,
      })),
    };
    const text = formatTicket(many, { includeInternal: true });
    expect(text).toContain("(5 earlier messages left out)");
    expect(text).not.toContain("message 4 x");
    expect(text).toContain("message 5 x");
    expect(text).toContain("[...]");
  });
});

describe("reading the answers", () => {
  it("summary: strips bullets, keeps at most 5 lines", () => {
    expect(parseSummary("Summary:\n- one\n* two\n1. three")).toEqual([
      "one",
      "two",
      "three",
    ]);
    expect(parseSummary("a\nb\nc\nd\ne\nf")).toHaveLength(5);
    expect(parseSummary("  \n ")).toBeNull();
  });

  it("reply: drops a subject line and wrapping quotes, caps the length", () => {
    expect(parseReply('Subject: Re: help\n"Hi Dana,\n\nDone."', 100)).toBe(
      "Hi Dana,\n\nDone.",
    );
    expect(parseReply("Here is a draft reply:\nHi Dana,", 100)).toBe(
      "Hi Dana,",
    );
    expect(parseReply("x".repeat(50), 10)).toHaveLength(10);
    expect(parseReply("   ", 10)).toBeNull();
  });

  it("triage: reads JSON in prose or fences, normalizes and caps tags", () => {
    expect(
      parseTriage(
        'Sure!\n```json\n{"priority":"HIGH","tags":["Billing ","billing","Refund","a","b"],"reason":" Duplicate. "}\n```',
      ),
    ).toEqual({
      priority: "high",
      tags: ["billing", "refund", "a"],
      reason: "Duplicate.",
    });
    expect(parseTriage('{"priority":"critical","tags":[]}')).toBeNull();
    expect(parseTriage("no json here")).toBeNull();
  });
});

describe("plan", () => {
  it("is on only when the plan says so, with its cap or the default", () => {
    expect(readAiAssistPlan(null)).toEqual({
      enabled: false,
      dailyLimit: DEFAULT_AI_DAILY_LIMIT,
    });
    expect(
      readAiAssistPlan({ ai_assist: true, ai_assist_daily_limit: 500 }),
    ).toEqual({
      enabled: true,
      dailyLimit: 500,
    });
    expect(
      readAiAssistPlan({ ai_assist: "yes", ai_assist_daily_limit: -1 }),
    ).toEqual({
      enabled: false,
      dailyLimit: DEFAULT_AI_DAILY_LIMIT,
    });
  });
});
