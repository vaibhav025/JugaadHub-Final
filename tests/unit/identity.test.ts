import { describe, expect, it } from "vitest";
import { buildIdentity, identityLabel, parseCampusEmail } from "@/lib/identity";

const ID = "6b5cef7e-2cb0-4815-a250-ce50b77de071";

describe("parseCampusEmail", () => {
  it("splits name.enrollment addresses", () => {
    expect(parseCampusEmail("vaibhav.00000000001@std.ggsipu.ac.in")).toEqual({ firstName: "Vaibhav", enrollment: "00000000001" });
  });
  it("handles addresses without a dot", () => {
    expect(parseCampusEmail("bhavya00000000002@std.ggsipu.ac.in")).toEqual({ firstName: "Bhavya", enrollment: "00000000002" });
  });
  it("returns no enrollment when the address has none", () => {
    expect(parseCampusEmail("raghav@std.ggsipu.ac.in")).toEqual({ firstName: "Raghav", enrollment: null });
  });
});

describe("buildIdentity", () => {
  it("uses the chosen full name when it matches the email's first name", () => {
    expect(buildIdentity(ID, "vaibhav.00000000001@std.ggsipu.ac.in", "VAIBHAV SINGLA")).toEqual({
      id: ID,
      name: "Vaibhav Singla",
      enrollment: "00000000001",
      campus: true,
    });
  });

  it("gives the same name whichever stored variant is passed", () => {
    const email = "bhavya.00000000002@std.ggsipu.ac.in";
    const names = ["Bhavya 00000000002", "bhavya.00000000002", "bhavya", null].map((n) => buildIdentity(ID, email, n).name);
    expect(new Set(names)).toEqual(new Set(["Bhavya"]));
  });

  it("ignores a chosen name that impersonates someone else", () => {
    const p = buildIdentity(ID, "vaibhav.00000000001@std.ggsipu.ac.in", "Rohan Garg");
    expect(p.name).toBe("Vaibhav");
    expect(p.enrollment).toBe("00000000001");
  });

  it("never shows an enrollment number for non-campus accounts", () => {
    expect(buildIdentity(ID, "someone12345678@gmail.com", "Some One")).toMatchObject({ name: "Some One", enrollment: null, campus: false });
  });

  it("labels with the enrollment number when present", () => {
    expect(identityLabel({ name: "Bhavya", enrollment: "00000000002" })).toBe("Bhavya · 00000000002");
    expect(identityLabel({ name: "Raghav", enrollment: null })).toBe("Raghav");
  });
});
