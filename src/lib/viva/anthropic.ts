import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { VivaQuestion } from "@/lib/content/schema";
import { followUpPrompt, gradePrompt, SYSTEM_PROMPT, type Grade } from "./core";
import type { ModelResult, Usage, VivaModel } from "./engine";

// Claude behind the VivaModel interface. Model and effort come from the environment
// (guide 10.3). Output is constrained to a JSON schema and validated again by the engine.
const FollowUpOut = z.object({ followUp: z.string() });
const GradeOut = z.object({ concept: z.number(), followUp: z.number(), terms: z.number(), strong: z.string(), missing: z.string() });

type Effort = "low" | "medium" | "high";

export function anthropicModel(env = process.env): VivaModel {
  const client = new Anthropic({ timeout: Number(env.VIVA_TIMEOUT_MS ?? 30_000), maxRetries: 1 });
  const model = env.VIVA_MODEL || "claude-opus-5-5";
  const effort = (["low", "medium", "high"].includes(env.VIVA_EFFORT ?? "") ? env.VIVA_EFFORT : "low") as Effort;

  async function call<T>(prompt: string, schema: z.ZodType<T>, maxTokens: number): Promise<ModelResult<T>> {
    const none: Usage = { input: 0, output: 0 };
    try {
      const r = await client.beta.messages.parse({
        model,
        max_tokens: maxTokens,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: prompt }],
        output_config: { effort, format: betaZodOutputFormat(schema) },
        // On a policy decline the API re-runs the request on a fallback model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
      const usage = { input: r.usage.input_tokens, output: r.usage.output_tokens };
      if (r.stop_reason === "refusal") return { value: null, usage, error: "refusal" };
      if (r.stop_reason === "max_tokens") return { value: null, usage, error: "max_tokens" };
      return r.parsed_output === null ? { value: null, usage, error: "invalid" } : { value: r.parsed_output as T, usage };
    } catch (e) {
      // Log the kind of failure only, never the answer text (guide 10.4).
      const kind =
        e instanceof Anthropic.RateLimitError ? "rate_limit"
        : e instanceof Anthropic.APIConnectionTimeoutError ? "timeout"
        : e instanceof Anthropic.APIConnectionError ? "connection"
        : e instanceof Anthropic.APIError ? `api_${e.status ?? "error"}`
        : "error";
      return { value: null, usage: none, error: kind };
    }
  }

  return {
    name: `anthropic:${model}`,
    async followUp(q: VivaQuestion, answer: string) {
      const r = await call(followUpPrompt(q, answer), FollowUpOut, 4000);
      return { ...r, value: r.value?.followUp ?? null };
    },
    async grade(q: VivaQuestion, answer: string, followUp: string, followUpAnswer: string) {
      return (await call(gradePrompt(q, answer, followUp, followUpAnswer), GradeOut, 6000)) as ModelResult<Grade>;
    },
  };
}
