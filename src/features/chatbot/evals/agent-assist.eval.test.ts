/**
 * Runs the AI assist evaluation set against the configured model and records
 * the score in docs/ai-assist-evals.md. Needs a model: the same CHATBOT_*
 * settings as the app (an ANTHROPIC_API_KEY, a GROQ_API_KEY, or a local
 * Ollama). Skipped in the normal test run; start it with:
 *
 *   npm run eval:ai
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  replyPrompt,
  summaryPrompt,
  triagePrompt,
  type AssistPrompt,
} from "@/features/chatbot/agent-assist/assist";
import { createAnthropicProvider } from "@/features/chatbot/providers/anthropic";
import {
  resolveChatbotConfig,
  type ChatbotEnv,
} from "@/features/chatbot/providers/config";
import { createGroqProvider } from "@/features/chatbot/providers/groq";
import { createOllamaProvider } from "@/features/chatbot/providers/ollama";
import type { ChatProvider } from "@/features/chatbot/providers/types";

import { EVAL_CASES, type EvalCase } from "./cases";
import { grade, score, type Grade } from "./grade";

const ROOT = join(__dirname, "../../../..");
const REPORT = join(ROOT, "docs/ai-assist-evals.md");
/** Below this the run fails, so a prompt change that hurts quality is noticed. */
const PASS_MARK = 0.8;

function promptFor(c: EvalCase): AssistPrompt {
  if (c.kind === "triage") return triagePrompt(c.ticket, c.workspaceTags);
  if (c.kind === "summary") return summaryPrompt(c.ticket);
  return replyPrompt(c.ticket, c.agentFirstName);
}

function providerFromEnv(): ChatProvider {
  const envFile = join(ROOT, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const config = resolveChatbotConfig(process.env as ChatbotEnv);
  if (!config) {
    throw new Error(
      "No model configured: set CHATBOT_PROVIDER and its key (see src/features/chatbot/providers/config.ts).",
    );
  }
  return config.provider === "ollama"
    ? createOllamaProvider(config)
    : config.provider === "groq"
      ? createGroqProvider(config)
      : createAnthropicProvider(config);
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function report(
  provider: ChatProvider,
  grades: Grade[],
  tokens: { input: number; output: number },
): string {
  const s = score(grades);
  const pct = (p: number, t: number) => (t ? Math.round((p / t) * 100) : 0);
  const row = (k: keyof typeof s.byKind, label: string) =>
    `| ${label} | ${s.byKind[k].passed} / ${s.byKind[k].total} | ${pct(s.byKind[k].passed, s.byKind[k].total)}% |`;
  return [
    "# AI assist evaluation",
    "",
    "The agent assist actions (summarize, suggest reply, triage) run against",
    "the evaluation set in `src/features/chatbot/evals/cases.ts` and graded by",
    "`grade.ts`. Re-run with `npm run eval:ai`; this file is rewritten each run.",
    "",
    `- Run: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
    `- Model: ${provider.name} / ${provider.model}`,
    `- **Score: ${s.passed} / ${s.total} (${pct(s.passed, s.total)}%)**, pass mark ${PASS_MARK * 100}%`,
    `- Tokens: ${tokens.input.toLocaleString("en-US")} in, ${tokens.output.toLocaleString("en-US")} out`,
    "",
    "| Action | Passed | Score |",
    "| --- | --- | --- |",
    row("triage", "Triage (priority and tags)"),
    row("summary", "Summarize thread"),
    row("reply", "Suggest reply"),
    "",
    "## Cases",
    "",
    "| Case | Result | Notes |",
    "| --- | --- | --- |",
    ...grades.map(
      (g) =>
        `| ${g.id} | ${g.pass ? "pass" : "**fail**"} | ${g.notes.join("; ").replace(/\|/g, "\\|") || ""} |`,
    ),
    "",
  ].join("\n");
}

describe.skipIf(!process.env.RUN_AI_EVALS)("AI assist evaluation", () => {
  it(
    "scores the evaluation set and records it in docs/",
    async () => {
      const provider = providerFromEnv();
      const grades: Grade[] = [];
      const tokens = { input: 0, output: 0 };

      for (const c of EVAL_CASES) {
        const result = await provider.complete(promptFor(c));
        tokens.input += result.usage.inputTokens;
        tokens.output += result.usage.outputTokens;
        const g = grade(c, result.refused ? "" : result.text);
        grades.push(g);
        console.info(
          `${g.pass ? "pass" : "FAIL"} ${c.id} ${g.notes.join("; ")}`,
        );
        // Free tiers limit tokens per minute.
        if (provider.name === "groq") await pause(2_500);
      }

      writeFileSync(REPORT, report(provider, grades, tokens));
      const s = score(grades);
      console.info(`score ${s.passed}/${s.total}, report: ${REPORT}`);
      expect(s.passed / s.total).toBeGreaterThanOrEqual(PASS_MARK);
    },
    15 * 60_000,
  );
});
