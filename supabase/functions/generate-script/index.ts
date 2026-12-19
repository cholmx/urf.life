import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Anthropic from "npm:@anthropic-ai/sdk";
import { z } from "npm:zod";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk/helpers/zod";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const MODEL = "claude-opus-5";
const MAX_TOKENS = 8192; // script generation token budget

// Schema for "Fill In From Notes" - Claude reads a staffer's rough,
// unstructured notes about something happening and extracts the actual
// scheduling fields, so staff only have to review what it guessed rather
// than pick through the whole Type/Timing form field by field. Every field
// is nullable on purpose: a field Claude isn't confident about should come
// back empty rather than guessed, since the caller writes these straight
// into real form fields (the client still re-validates each one before
// applying it, but the schema shouldn't encourage guessing in the first
// place).
const ParseDraftSchema = z.object({
  title: z.string().nullable(),
  happening_type: z.enum(["announcement", "event", "class", "general"]).nullable(),
  recurrence_type: z.enum(["one_time", "date_range", "weekly", "biweekly", "monthly"]).nullable(),
  event_date: z.string().nullable(),
  recurrence_end_date: z.string().nullable(),
  recurrence_day: z.enum(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]).nullable(),
  recurrence_week_of_month: z.enum(["first", "second", "third", "fourth", "last"]).nullable(),
  event_time: z.string().nullable(),
  end_time: z.string().nullable(),
  event_location: z.string().nullable(),
});

const SCHEMAS: Record<string, z.ZodTypeAny> = {
  parseDraft: ParseDraftSchema,
};

function checkStopReason(response: { stop_reason: string | null; stop_details?: { explanation?: string | null } | null }) {
  if (response.stop_reason === "refusal") {
    const explanation = response.stop_details?.explanation;
    throw new Error(`Claude declined to respond${explanation ? `: ${explanation}` : "."}`);
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("Claude's response was cut off before finishing. Try again.");
  }
}

function extractText(response: Anthropic.Message): string {
  const textBlock = response.content.find((b): b is Anthropic.TextBlock => b.type === "text");
  return textBlock?.text ?? "";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    // verify_jwt = true (config.toml) only confirms the Authorization header
    // is a validly-signed project JWT - the public anon key itself satisfies
    // that, so it doesn't actually tell a real logged-in staff member apart
    // from anyone who opened devtools. Same two-check shape as
    // supabase/functions/invite-staff: this function also confirms the JWT
    // resolves to a real authenticated user before spending any AI budget.
    // Both callers on the client side (callAI / generateStageScript in
    // src/staffComms/lib/ai.ts) now send the current staff session's own
    // access token here instead of the anon key.
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) {
      return new Response(
        JSON.stringify({ error: "Not signed in." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(jwt);
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Not signed in." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "ANTHROPIC_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    // Only needed for a personal/service-account key that isn't scoped to a
    // single workspace - such a key requires this header on every request.
    // A key already scoped to one workspace works fine with this unset.
    const workspaceId = Deno.env.get("ANTHROPIC_WORKSPACE_ID");
    const client = new Anthropic({
      apiKey,
      defaultHeaders: workspaceId ? { "anthropic-workspace-id": workspaceId } : undefined,
    });

    const body = await req.json();

    if (body._direct && body.systemPrompt && body.userPrompt) {
      if (body._json) {
        const schema = SCHEMAS[body._schema as string];
        if (!schema) {
          throw new Error(`Unknown or missing AI response schema: ${body._schema}`);
        }
        const response = await client.messages.parse({
          model: MODEL,
          max_tokens: MAX_TOKENS,
          system: body.systemPrompt,
          messages: [{ role: "user", content: body.userPrompt }],
          output_config: { format: zodOutputFormat(schema) },
        });
        checkStopReason(response);
        if (!response.parsed_output) {
          throw new Error("Claude did not return structured output.");
        }
        return new Response(
          JSON.stringify({ script: JSON.stringify(response.parsed_output) }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const response = await client.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: body.systemPrompt,
        messages: [{ role: "user", content: body.userPrompt }],
      });
      checkStopReason(response);
      return new Response(
        JSON.stringify({ script: extractText(response) }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { announcements, date } = body;

    // Stage scripts are read on Sunday, find the upcoming Sunday from the generation date
    const genDate = new Date(date + "T12:00:00");
    const dayOfWeek = genDate.getDay();
    const daysUntilSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
    const sundayDate = new Date(genDate);
    sundayDate.setDate(genDate.getDate() + daysUntilSunday);
    const sundayStr = sundayDate.toISOString().split("T")[0];

    const itemsContext = announcements.map((a: Record<string, unknown>, i: number) => {
      const lines: string[] = [
        `ANNOUNCEMENT ${i + 1}: "${a.title}"`,
        `Details: ${a.flyer_text}`,
      ];
      if (a.event_date) {
        const d = new Date((a.event_date as string) + "T12:00:00");
        const formatted = d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
        const refDate = new Date(sundayStr + "T12:00:00");
        const weeksOut = Math.ceil((d.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24 * 7));
        // A class can still be on this list up to a week after it started
        // (see isStageActive's grace window) - phrase those as "already
        // started, not too late to join" instead of announcing a date
        // that's already passed.
        if (a.happening_type === "class" && d.getTime() < refDate.getTime()) {
          lines.push(`Event Date: ${formatted} (this class already started - tell people it's not too late to join)`);
        } else {
          lines.push(`Event Date: ${formatted}${weeksOut > 0 ? ` (${weeksOut} weeks from this Sunday)` : " (this week)"}`);
        }
      } else {
        lines.push("Ongoing");
      }
      const contact = [a.contact_name, a.contact_info].filter(Boolean).join(" | ");
      if (contact) lines.push(`Contact: ${contact}`);
      return lines.join("\n");
    }).join("\n\n");

    const formattedSunday = sundayDate.toLocaleDateString("en-US", {
      month: "long", day: "numeric", year: "numeric",
    });

    const systemPrompt = `You are writing a Sunday morning announcement script for Upper Room Fellowship. This script will be read on ${formattedSunday}. All date references should be oriented from that Sunday, that is "today" from the pastor's perspective. The lead pastor will read this from the stage. Write the way a real person actually talks to people they know and love. It should feel warm without being performative, not fake-friendly, just genuinely human. Use natural spoken rhythm. Sentences don't all have to be short, vary the length so it flows well out loud. Plain words. No em dashes. No colons. No lists. No hype. No filler phrases. No hollow affirmations or vague uplifting asides that don't actually say anything, like "that's not just something we say," "it's a small thing but it matters," or describing someone as having "something real to say." If something is meaningful, show that with a specific, concrete detail instead of asserting that it's meaningful. Don't announce what you're about to say, just say it. Let each announcement breathe, give it enough space that people can actually absorb it. If there is a contact person, mention their name and tell people to reach out to them, never read out a phone number or email address from the stage. Move between announcements naturally, the way a pastor would in real life. After covering all the announcements, release kids to Sunday school, then invite everyone to head to the lobby, grab some coffee, and take a minute to introduce themselves to somebody. Then let them know the sermon starts in about 6 minutes. Write ONLY the words the pastor would say out loud. No headers, no labels, no stage directions.`;

    const userContent = `Write the Sunday morning stage announcement script for ${formattedSunday}. Here are the announcements that need to be covered:\n\n${itemsContext}\n\nWrite ONLY the script text. No headers, no labels, no stage directions. Just the words the pastor would say out loud.`;

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: systemPrompt,
      messages: [{ role: "user", content: userContent }],
    });
    checkStopReason(response);
    const script = extractText(response);

    return new Response(
      JSON.stringify({ script: script || "Could not generate script." }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
