/**
 * Grades one model answer against its evaluation case. Pure: the live run
 * (agent-assist.eval.ts) and the unit tests (grade.test.ts) share it. The
 * answer is read with the same parsers the app uses, so an answer the app
 * couldn't show fails here too.
 */
import {
  parseReply,
  parseSummary,
  parseTriage,
} from "@/features/chatbot/agent-assist/assist";
import { TICKET_REPLY_MAX } from "@/features/tickets/lib/schemas";

import type { EvalCase } from "./cases";

export type Grade = {
  id: string;
  kind: EvalCase["kind"];
  pass: boolean;
  notes: string[];
};

const test = (pattern: RegExp, text: string) =>
  new RegExp(pattern.source, "im").test(text);

function mentions(
  text: string,
  must: RegExp[],
  mustNot: RegExp[] = [],
): string[] {
  const notes: string[] = [];
  for (const p of must) {
    if (!test(p, text)) notes.push(`missing ${p.source}`);
  }
  for (const p of mustNot) {
    if (test(p, text)) notes.push(`must not say ${p.source}`);
  }
  return notes;
}

export function grade(c: EvalCase, output: string): Grade {
  const notes: string[] = [];

  if (c.kind === "triage") {
    const t = parseTriage(output);
    if (!t) {
      notes.push("unreadable JSON");
    } else {
      if (!c.priority.includes(t.priority)) {
        notes.push(
          `priority ${t.priority}, expected ${c.priority.join(" or ")}`,
        );
      }
      if (
        c.tagsAnyOf &&
        !t.tags.some((tag) => c.tagsAnyOf!.some((p) => test(p, tag)))
      ) {
        notes.push(
          `tags [${t.tags.join(", ")}] miss ${c.tagsAnyOf.map((p) => p.source).join(" | ")}`,
        );
      }
    }
  } else if (c.kind === "summary") {
    const lines = parseSummary(output);
    if (!lines) {
      notes.push("empty summary");
    } else {
      // parseSummary keeps at most 5; count what the model actually wrote.
      const written = output.split("\n").filter((l) => l.trim()).length;
      if (written < 3 || written > 5)
        notes.push(`${written} lines, expected 3-5`);
      notes.push(
        ...mentions(lines.join("\n"), c.mustMention, c.mustNotMention),
      );
    }
  } else {
    const reply = parseReply(output, TICKET_REPLY_MAX);
    if (!reply) {
      notes.push("empty reply");
    } else {
      const words = reply.split(/\s+/).filter(Boolean).length;
      if (words > 200) notes.push(`${words} words, expected under 200`);
      notes.push(...mentions(reply, c.mustMention, c.mustNotMention));
    }
  }

  return { id: c.id, kind: c.kind, pass: notes.length === 0, notes };
}

export type Score = {
  passed: number;
  total: number;
  byKind: Record<EvalCase["kind"], { passed: number; total: number }>;
};

export function score(grades: Grade[]): Score {
  const byKind: Score["byKind"] = {
    triage: { passed: 0, total: 0 },
    summary: { passed: 0, total: 0 },
    reply: { passed: 0, total: 0 },
  };
  for (const g of grades) {
    byKind[g.kind].total += 1;
    if (g.pass) byKind[g.kind].passed += 1;
  }
  return {
    passed: grades.filter((g) => g.pass).length,
    total: grades.length,
    byKind,
  };
}
