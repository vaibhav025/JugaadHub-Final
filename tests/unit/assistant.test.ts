import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "./fakeSupabase";
import { askLlm, resetLlmState } from "@/lib/server/llm";
import { resetCatalogueCache, searchCatalogue, searchWords } from "@/lib/server/search";

const fake = createFakeSupabase();
vi.mock("@/lib/server/supabaseAdmin", () => ({ supabaseAdmin: () => fake.client }));

const says = (content: string) => Response.json({ choices: [{ message: { content } }] });
const item = (id: string, title: string, category: string, description = "") => ({ id, title, category, description, dailyRent: 50, owner_name: "Riya", image: null });
const ITEMS = [item("1", "Canon DSLR", "Videography"), item("2", "Arduino Uno kit", "Lab Gear"), item("3", "Casio fx-991", "Lab Gear", "Scientific calculator")];

/** Answers per provider host, and records which hosts were asked. */
const providers = (replies: Record<string, () => Response | Promise<Response>>) => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const host = Object.keys(replies).find((h) => url.includes(h))!;
    asked.push(host);
    return replies[host]();
  });
  return asked;
};

beforeEach(() => {
  fake.reset();
  resetLlmState();
  resetCatalogueCache();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const [k, v] of Object.entries({ GROQ_API_KEY: "a", GEMINI_API_KEY: "b", OPENROUTER_API_KEY: "c", GROQ_MODELS: "g1", GEMINI_MODELS: "m1", OPENROUTER_MODELS: "o1" })) vi.stubEnv(k, v);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("switching between AI providers", () => {
  it("moves to the next provider when one is out of quota, and skips it until it has rested", async () => {
    const asked = providers({ groq: () => new Response("", { status: 429, headers: { "retry-after": "120" } }), googleapis: () => says("hi") });
    let now = 1_000_000;
    expect((await askLlm("s", "u", [], () => now))?.provider).toBe("gemini:m1");
    expect((await askLlm("s", "u", [], () => now))?.text).toBe("hi");
    expect(asked).toEqual(["groq", "googleapis", "googleapis"]);
    now += 121_000;
    await askLlm("s", "u", [], () => now);
    expect(asked.slice(3)).toEqual(["groq", "googleapis"]);
  });

  it("survives network errors, broken replies and empty answers", async () => {
    providers({
      groq: () => Promise.reject(new Error("offline")),
      googleapis: () => new Response("not json"),
      openrouter: () => says("still here"),
    });
    expect((await askLlm("s", "u", []))?.text).toBe("still here");
  });

  it("skips providers without a key, and returns null when nobody can answer", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const asked = providers({ googleapis: () => new Response("", { status: 500 }) });
    expect(await askLlm("s", "u", [])).toBeNull();
    expect(asked).toEqual(["googleapis"]);
  });
});

describe("catalogue search", () => {
  const titles = (q: string) => searchCatalogue(ITEMS, searchWords(q)).map((i) => i.title);
  it("understands Hinglish requests and related words", () => {
    expect(titles("mujhe camera chahiye")).toEqual(["Canon DSLR"]);
    expect(titles("calculators")).toEqual(["Casio fx-991"]);
    expect(titles("drone")).toEqual([]);
  });
});

describe("chat route", () => {
  const ask = async (userMessage: string) => {
    const { POST } = await import("@/app/api/chat/route");
    fake.signIn({ id: "22222222-2222-4222-8222-222222222222", email: "renter@std.ggsipu.ac.in" });
    return POST(new Request("http://localhost", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ userMessage }) }));
  };

  it("answers a plain item search without calling any AI", async () => {
    const asked = providers({});
    fake.queue("items", { data: ITEMS, error: null });
    const body = await (await ask("mujhe dslr chahiye")).json();
    expect(body.items.map((i: { title: string }) => i.title)).toEqual(["Canon DSLR"]);
    expect(asked).toEqual([]);
  });

  it("still answers when every provider and the catalogue are down", async () => {
    providers({ groq: () => new Response("", { status: 503 }), googleapis: () => new Response("", { status: 429 }), openrouter: () => new Response("", { status: 401 }) });
    fake.queue("items", { data: null, error: { message: "down" } });
    const res = await ask("deposit kab wapas milega?");
    expect(res.status).toBe(200);
    expect((await res.json()).reply).toMatch(/48 hours/);
  });
});
