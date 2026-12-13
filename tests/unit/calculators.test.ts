import { describe, expect, it } from "vitest";
import {
  bmi,
  convertUnits,
  dropsPerMinute,
  fluidBalance,
  infusionDuration,
  ivFlowRate,
  liquidDose,
  percentage,
  round,
  tabletDose,
  weightBasedDose,
  type CalcResult,
} from "@/lib/calculators";

function ok(r: CalcResult) {
  if (!r.ok) throw new Error(`Expected success, got ${JSON.stringify(r.errors)}`);
  return r;
}
function errs(r: CalcResult) {
  if (r.ok) throw new Error("Expected errors");
  return r.errors;
}

describe("nursing calculators", () => {
  it("rounds without floating point surprises", () => {
    expect(round(1.005, 2)).toBe(1.01);
    expect(round(41.6666, 0)).toBe(42);
  });

  it("works out tablets and warns about splitting", () => {
    const r = ok(tabletDose({ desired: 500, stock: 250 }));
    expect(r.value).toBe(2);
    expect(r.warnings).toHaveLength(0);
    expect(r.steps.at(-1)).toContain("2 tablet");
    expect(ok(tabletDose({ desired: 125, stock: 250 })).warnings[0]).toMatch(/half tablet/);
    expect(ok(tabletDose({ desired: 100, stock: 30 })).warnings[0]).toMatch(/not a whole or half/);
    expect(ok(tabletDose({ desired: 1000, stock: 100 })).warnings.some((w) => /More than 4/.test(w))).toBe(true);
  });

  it("refuses zero, negative, empty and non-numeric input instead of dividing by zero", () => {
    expect(errs(tabletDose({ desired: 500, stock: 0 })).stock).toMatch(/more than zero/);
    expect(errs(tabletDose({ desired: -5, stock: 10 })).desired).toMatch(/more than zero/);
    expect(errs(tabletDose({ desired: "", stock: 10 })).desired).toMatch(/Enter/);
    expect(errs(tabletDose({ desired: "abc", stock: 10 })).desired).toMatch(/number/);
    expect(errs(tabletDose({ desired: "1e12", stock: 10 })).desired).toMatch(/too large/);
    expect(errs(dropsPerMinute({ volume: 1000, minutes: 0, dropFactor: 20 })).minutes).toBeDefined();
    expect(errs(infusionDuration({ volume: 500, rate: 0 })).rate).toBeDefined();
    expect(errs(ivFlowRate({ volume: 500, hours: 0, minutes: 0 })).hours).toMatch(/longer than zero/);
    expect(errs(percentage({ mode: "what_percent", a: 5, b: 0 })).b).toBeDefined();
    expect(errs(bmi({ weightKg: 70, heightCm: 0 })).heightCm).toBeDefined();
  });

  it("works out liquid volumes with 'want over have times volume'", () => {
    const r = ok(liquidDose({ desired: 250, stock: 125, volume: 5 }));
    expect(r.value).toBe(10);
    expect(r.unit).toBe("mL");
    expect(r.formula).toContain("Stock volume");
  });

  it("works out pump rates in mL per hour, including minutes", () => {
    expect(ok(ivFlowRate({ volume: 1000, hours: 8 })).value).toBe(125);
    expect(ok(ivFlowRate({ volume: 100, hours: 0, minutes: 30 })).value).toBe(200);
    expect(errs(ivFlowRate({ volume: 100, hours: 1, minutes: 75 })).minutes).toBeDefined();
  });

  it("works out drops per minute and rounds to a whole drop", () => {
    const r = ok(dropsPerMinute({ volume: 1000, minutes: 480, dropFactor: 20 }));
    expect(r.value).toBe(42);
    expect(r.steps.join(" ")).toContain("41.67");
    expect(r.warnings).toHaveLength(0);
    expect(ok(dropsPerMinute({ volume: 500, minutes: 240, dropFactor: 60 })).value).toBe(125);
    expect(ok(dropsPerMinute({ volume: 1000, minutes: 480, dropFactor: 13 })).warnings[0]).toMatch(/not one of the common/);
    expect(errs(dropsPerMinute({ volume: 1000, minutes: 480, dropFactor: 20.5 })).dropFactor).toMatch(/whole number/);
  });

  it("works out how long an infusion takes", () => {
    const r = ok(infusionDuration({ volume: 1000, rate: 125 }));
    expect(r.display).toBe("8 h 0 min");
    expect(ok(infusionDuration({ volume: 500, rate: 120 })).display).toBe("4 h 10 min");
  });

  it("works out weight-based doses and flags a dose above the maximum", () => {
    const r = ok(weightBasedDose({ dosePerKg: 15, weightKg: 20 }));
    expect(r.value).toBe(300);
    const split = ok(weightBasedDose({ dosePerKg: 30, weightKg: 20, dosesPerDay: 3 }));
    expect(split.value).toBe(200);
    expect(split.display).toContain("per dose");
    const over = ok(weightBasedDose({ dosePerKg: 15, weightKg: 80, maxDose: 1000 }));
    expect(over.warnings[0]).toMatch(/more than the maximum/);
    expect(errs(weightBasedDose({ dosePerKg: 15, weightKg: 20, dosesPerDay: 2.5 })).dosesPerDay).toBeDefined();
  });

  it("converts units of the same kind only", () => {
    expect(ok(convertUnits({ value: 0.5, from: "g", to: "mg" })).value).toBe(500);
    expect(ok(convertUnits({ value: 250, from: "mcg", to: "mg" })).value).toBe(0.25);
    expect(ok(convertUnits({ value: 1.5, from: "L", to: "mL" })).value).toBe(1500);
    expect(ok(convertUnits({ value: 10, from: "kg", to: "lb" })).value).toBeCloseTo(22.046, 3);
    expect(ok(convertUnits({ value: 0, from: "g", to: "mg" })).value).toBe(0);
    expect(errs(convertUnits({ value: 5, from: "mg", to: "mL" })).to).toMatch(/same kind/);
    expect(errs(convertUnits({ value: 5, from: "stone", to: "kg" })).from).toBeDefined();
  });

  it("adds up a fluid balance", () => {
    const r = ok(fluidBalance({ intake: [500, "250", ""], output: [300, 200] }));
    expect(r.value).toBe(250);
    expect(r.display).toBe("+250 mL");
    expect(ok(fluidBalance({ intake: [100], output: [400] })).display).toBe("-300 mL");
    expect(errs(fluidBalance({ intake: [], output: [] })).form).toBeDefined();
    expect(errs(fluidBalance({ intake: [-50], output: [] }))["intake.0"]).toMatch(/negative/);
  });

  it("works out BMI with adult categories and its limits", () => {
    const r = ok(bmi({ weightKg: 70, heightCm: 175 }));
    expect(r.value).toBe(22.9);
    expect(r.steps.at(-1)).toContain("healthy weight");
    expect(r.warnings[0]).toMatch(/children/);
    expect(ok(bmi({ weightKg: 95, heightCm: 170 })).steps.at(-1)).toContain("obesity");
  });

  it("works out percentages both ways", () => {
    expect(ok(percentage({ mode: "what_percent", a: 45, b: 60 })).value).toBe(75);
    expect(ok(percentage({ mode: "percent_of", a: 5, b: 500 })).value).toBe(25);
  });
});
