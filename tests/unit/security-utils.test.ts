import { describe, expect, it } from "vitest";
import { createHmac } from "crypto";
import { z } from "zod";
import { verifyPaymentSignature, verifyWebhookSignature, generateOtp } from "@/lib/server/razorpay";
import { sniffImage } from "@/lib/server/images";
import { sanitizeSearch } from "@/lib/server/search";
import { ApiError, dbError, rateLimit, readJson } from "@/lib/server/http";
import { isAllowedEmail, minOfferFor } from "@/lib/config";
import { getEscrowStage } from "@/components/ui/EscrowTimeline";

describe("Razorpay signatures", () => {
  const secret = "s3cret";
  const sign = (s: string) => createHmac("sha256", secret).update(s).digest("hex");

  it("accepts a correct checkout signature", () => {
    expect(verifyPaymentSignature("order_1", "pay_1", sign("order_1|pay_1"), secret)).toBe(true);
  });

  it("rejects a tampered order, payment or signature", () => {
    const good = sign("order_1|pay_1");
    expect(verifyPaymentSignature("order_2", "pay_1", good, secret)).toBe(false);
    expect(verifyPaymentSignature("order_1", "pay_2", good, secret)).toBe(false);
    const flipped = good.slice(0, -1) + (good.endsWith("0") ? "1" : "0");
    expect(verifyPaymentSignature("order_1", "pay_1", flipped, secret)).toBe(false);
    expect(verifyPaymentSignature("order_1", "pay_1", "", secret)).toBe(false);
  });

  it("verifies webhook bodies byte-for-byte", () => {
    const body = JSON.stringify({ event: "payment.captured" });
    expect(verifyWebhookSignature(body, sign(body), secret)).toBe(true);
    expect(verifyWebhookSignature(body + " ", sign(body), secret)).toBe(false);
  });
});

describe("handover OTP", () => {
  it("is always 4 digits", () => {
    for (let i = 0; i < 500; i++) expect(generateOtp()).toMatch(/^\d{4}$/);
  });
});

describe("image sniffing (upload validation)", () => {
  it("detects JPEG, PNG and WebP from magic bytes", () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    expect(sniffImage(webp)).toBe("image/webp");
  });

  it("rejects HTML/SVG/scripts disguised as images", () => {
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("<!doctype html>"))).toBeNull();
    expect(sniffImage(new Uint8Array([]))).toBeNull();
  });
});

describe("AI search sanitizer (PostgREST filter injection)", () => {
  it("strips filter syntax characters", () => {
    const out = sanitizeSearch("camera%,owner.ilike.*,(is_available.eq.false)");
    expect(out).not.toMatch(/[,().*%]/);
  });

  it("keeps normal words and limits length", () => {
    expect(sanitizeSearch("DSLR  camera")).toBe("DSLR camera");
    expect(sanitizeSearch("a".repeat(200)).length).toBe(40);
    expect(sanitizeSearch(undefined)).toBe("");
  });
});

describe("campus email rule", () => {
  it("allows only @std.ggsipu.ac.in (case-insensitive)", () => {
    expect(isAllowedEmail("riya.01@std.ggsipu.ac.in")).toBe(true);
    expect(isAllowedEmail("RIYA@STD.GGSIPU.AC.IN ")).toBe(true);
    expect(isAllowedEmail("riya@gmail.com")).toBe(false);
    expect(isAllowedEmail("riya@std.ggsipu.ac.in.evil.com")).toBe(false);
    expect(isAllowedEmail("riya@fakestd.ggsipu.ac.in")).toBe(false);
    expect(isAllowedEmail(null)).toBe(false);
  });
});

describe("offer floor", () => {
  it("is 60% of the daily rent, never below ₹10 or above the rent", () => {
    expect(minOfferFor(100)).toBe(60);
    expect(minOfferFor(12)).toBe(10);
    expect(minOfferFor(5)).toBe(5);
  });
});

describe("rate limiter", () => {
  it("throws 429 after the limit within the window and resets after", () => {
    const key = `test-${Math.random()}`;
    rateLimit(key, 2, 1000, 0);
    rateLimit(key, 2, 1000, 10);
    expect(() => rateLimit(key, 2, 1000, 20)).toThrowError(ApiError);
    expect(() => rateLimit(key, 2, 1000, 1001)).not.toThrow();
  });
});

describe("request body validation", () => {
  const schema = z.object({ n: z.number().int() });
  const req = (body: string, len?: number) =>
    new Request("http://x", { method: "POST", body, headers: len ? { "content-length": String(len) } : {} });

  it("parses valid JSON", async () => {
    await expect(readJson(req('{"n":3}'), schema)).resolves.toEqual({ n: 3 });
  });

  it("rejects invalid JSON, wrong types and oversized bodies", async () => {
    await expect(readJson(req("{nope"), schema)).rejects.toMatchObject({ status: 400 });
    await expect(readJson(req('{"n":"3"}'), schema)).rejects.toMatchObject({ status: 400 });
    await expect(readJson(req("{}", 999_999), schema)).rejects.toMatchObject({ status: 413 });
  });
});

describe("database error mapping", () => {
  it("maps known SQL exceptions to safe messages and hides unknown ones", () => {
    expect(dbError({ message: "INSUFFICIENT_BALANCE" }).status).toBe(402);
    expect(dbError({ message: "ITEM_UNAVAILABLE" }).code).toBe("ITEM_UNAVAILABLE");
    const unknown = dbError({ message: 'relation "secret_table" does not exist' });
    expect(unknown.status).toBe(500);
    expect(unknown.message).not.toContain("secret_table");
  });
});

describe("escrow timeline stage", () => {
  it("follows handover → escrow held → returned → released", () => {
    expect(getEscrowStage({ status: "active" })).toBe(0);
    expect(getEscrowStage({ status: "active", before_image: "a" })).toBe(1);
    expect(getEscrowStage({ status: "active", before_image: "a", after_image: "b" })).toBe(3);
    expect(getEscrowStage({ status: "completed", before_image: "a", after_image: "b" })).toBe(4);
  });
});
