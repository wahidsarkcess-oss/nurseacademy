/**
 * Nursing calculators. Pure functions with no side effects, used by the
 * calculator page and covered by unit tests. Each returns either the answer
 * with the formula and every working step, or field errors. Inputs are
 * checked first, so nothing ever divides by zero.
 *
 * These are standard textbook formulas. Institutions may use different
 * rounding rules, drop factors and protocols, and every medication
 * calculation must be independently checked before clinical use.
 */

export type CalcSuccess = {
  ok: true;
  value: number;
  unit: string;
  /** The answer as shown to the user, already rounded. */
  display: string;
  formula: string;
  steps: string[];
  warnings: string[];
  explanation: string;
};
export type CalcFailure = { ok: false; errors: Record<string, string> };
export type CalcResult = CalcSuccess | CalcFailure;

/** Largest value any field accepts, to catch typing slips such as extra zeros. */
const MAX_INPUT = 1_000_000;

/** Rounds to a number of decimal places without floating-point surprises such as 1.005 becoming 1. */
export function round(value: number, places = 2): number {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Formats a number with up to `places` decimals and no trailing zeros. */
export function fmt(value: number, places = 2): string {
  return round(value, places).toLocaleString("en-GB", { maximumFractionDigits: places });
}

type FieldSpec = { label: string; min?: number; allowZero?: boolean; max?: number; integer?: boolean };

/** Reads a field: accepts numbers or numeric strings, returns an error message when invalid. */
function read(errors: Record<string, string>, key: string, raw: unknown, spec: FieldSpec): number {
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim().replace(/,/g, "") : "";
  if (text === "") {
    errors[key] = `Enter the ${spec.label}.`;
    return NaN;
  }
  const n = Number(text);
  if (!Number.isFinite(n)) {
    errors[key] = `The ${spec.label} must be a number.`;
    return NaN;
  }
  if (spec.integer && !Number.isInteger(n)) {
    errors[key] = `The ${spec.label} must be a whole number.`;
    return NaN;
  }
  if (spec.allowZero ? n < 0 : n <= 0) {
    errors[key] = spec.allowZero ? `The ${spec.label} cannot be negative.` : `The ${spec.label} must be more than zero.`;
    return NaN;
  }
  if (spec.min !== undefined && n < spec.min) {
    errors[key] = `The ${spec.label} must be at least ${fmt(spec.min)}.`;
    return NaN;
  }
  const max = spec.max ?? MAX_INPUT;
  if (n > max) {
    errors[key] = `The ${spec.label} looks too large. Check it and try again (the limit here is ${fmt(max)}).`;
    return NaN;
  }
  return n;
}

function fail(errors: Record<string, string>): CalcFailure | null {
  return Object.keys(errors).length ? { ok: false, errors } : null;
}

// ---------------------------------------------------------------------------
// 1. Tablet dose
// ---------------------------------------------------------------------------
export function tabletDose(input: { desired: unknown; stock: unknown; unit?: string }): CalcResult {
  const errors: Record<string, string> = {};
  const desired = read(errors, "desired", input.desired, { label: "prescribed dose" });
  const stock = read(errors, "stock", input.stock, { label: "strength of one tablet" });
  const f = fail(errors);
  if (f) return f;
  const unit = input.unit || "mg";
  const tablets = desired / stock;
  const warnings: string[] = [];
  const half = tablets * 2;
  if (Math.abs(half - Math.round(half)) > 1e-9) {
    warnings.push("The answer is not a whole or half tablet. Check the prescription, whether another strength is stocked, and whether this tablet may be split.");
  } else if (!Number.isInteger(tablets)) {
    warnings.push("This needs a half tablet. Only split tablets that are scored and safe to split, as the product information says.");
  }
  if (tablets > 4) warnings.push("More than 4 tablets for one dose is unusual. Check the prescription and the tablet strength.");
  return {
    ok: true,
    value: round(tablets, 2),
    unit: "tablet(s)",
    display: `${fmt(tablets)} tablet(s)`,
    formula: "Tablets = Dose prescribed ÷ Strength of one tablet",
    steps: [
      `Dose prescribed = ${fmt(desired)} ${unit}`,
      `Strength of one tablet = ${fmt(stock)} ${unit}`,
      `${fmt(desired)} ${unit} ÷ ${fmt(stock)} ${unit} = ${fmt(tablets, 4)} tablet(s)`,
    ],
    warnings,
    explanation: "Dividing what is prescribed by what one tablet contains tells you how many tablets make up the dose. Both must be in the same unit.",
  };
}

// ---------------------------------------------------------------------------
// 2. Liquid medication
// ---------------------------------------------------------------------------
export function liquidDose(input: { desired: unknown; stock: unknown; volume: unknown; unit?: string }): CalcResult {
  const errors: Record<string, string> = {};
  const desired = read(errors, "desired", input.desired, { label: "prescribed dose" });
  const stock = read(errors, "stock", input.stock, { label: "amount of medicine in the stock solution" });
  const volume = read(errors, "volume", input.volume, { label: "volume that amount is in" });
  const f = fail(errors);
  if (f) return f;
  const unit = input.unit || "mg";
  const ml = (desired / stock) * volume;
  const warnings: string[] = [];
  if (desired > stock * 10) warnings.push("The dose is more than ten times the stock amount. Check the units and the stock strength.");
  return {
    ok: true,
    value: round(ml, 2),
    unit: "mL",
    display: `${fmt(ml)} mL`,
    formula: "Volume = (Dose prescribed ÷ Stock strength) × Stock volume",
    steps: [
      `Dose prescribed = ${fmt(desired)} ${unit}`,
      `Stock strength = ${fmt(stock)} ${unit} in ${fmt(volume)} mL`,
      `${fmt(desired)} ÷ ${fmt(stock)} = ${fmt(desired / stock, 4)}`,
      `${fmt(desired / stock, 4)} × ${fmt(volume)} mL = ${fmt(ml, 4)} mL`,
    ],
    warnings,
    explanation: "This is the 'what you want over what you have, times what it's in' method. Use an oral syringe for liquid medicines, not a cup, for small volumes.",
  };
}

// ---------------------------------------------------------------------------
// 3. IV flow rate (mL per hour, for pumps)
// ---------------------------------------------------------------------------
export function ivFlowRate(input: { volume: unknown; hours: unknown; minutes?: unknown }): CalcResult {
  const errors: Record<string, string> = {};
  const volume = read(errors, "volume", input.volume, { label: "volume to infuse" });
  const hours = read(errors, "hours", input.hours === "" || input.hours === undefined ? "0" : input.hours, { label: "hours", allowZero: true, max: 168 });
  const minutes = read(errors, "minutes", input.minutes === "" || input.minutes === undefined ? "0" : input.minutes, { label: "minutes", allowZero: true, max: 59, integer: true });
  if (!errors.hours && !errors.minutes && hours + minutes / 60 <= 0) errors.hours = "Enter a time longer than zero.";
  const f = fail(errors);
  if (f) return f;
  const totalHours = hours + minutes / 60;
  const rate = volume / totalHours;
  return {
    ok: true,
    value: round(rate, 1),
    unit: "mL/h",
    display: `${fmt(rate, 1)} mL/h`,
    formula: "Rate (mL/h) = Volume (mL) ÷ Time (hours)",
    steps: [
      `Volume = ${fmt(volume)} mL`,
      minutes ? `Time = ${fmt(hours)} h + ${minutes} min = ${fmt(totalHours, 4)} h` : `Time = ${fmt(totalHours)} h`,
      `${fmt(volume)} mL ÷ ${fmt(totalHours, 4)} h = ${fmt(rate, 4)} mL/h`,
    ],
    warnings: ["Set the pump exactly as prescribed and follow your local rounding rules for infusion pumps."],
    explanation: "An infusion pump is set in millilitres per hour, so divide the volume by the time in hours.",
  };
}

// ---------------------------------------------------------------------------
// 4. Drops per minute (gravity giving sets)
// ---------------------------------------------------------------------------
export const STANDARD_DROP_FACTORS = [10, 15, 20, 60] as const;

export function dropsPerMinute(input: { volume: unknown; minutes: unknown; dropFactor: unknown }): CalcResult {
  const errors: Record<string, string> = {};
  const volume = read(errors, "volume", input.volume, { label: "volume to infuse" });
  const minutes = read(errors, "minutes", input.minutes, { label: "time in minutes", max: 10080 });
  const dropFactor = read(errors, "dropFactor", input.dropFactor, { label: "drop factor", integer: true, max: 100 });
  const f = fail(errors);
  if (f) return f;
  const exact = (volume * dropFactor) / minutes;
  const drops = Math.round(exact);
  const warnings: string[] = [];
  if (!(STANDARD_DROP_FACTORS as readonly number[]).includes(dropFactor)) {
    warnings.push(`A drop factor of ${dropFactor} drops/mL is not one of the common values (10, 15, 20, 60). Check the giving set packaging.`);
  }
  if (drops < 1) warnings.push("The rate is under 1 drop a minute, which cannot be counted reliably. A pump is usually needed.");
  if (drops > 200) warnings.push("More than 200 drops a minute cannot be counted reliably by eye. Check the figures and consider a pump.");
  return {
    ok: true,
    value: drops,
    unit: "drops/min",
    display: `${drops} drops/min`,
    formula: "Drops per minute = (Volume (mL) × Drop factor (drops/mL)) ÷ Time (minutes)",
    steps: [
      `Volume = ${fmt(volume)} mL, drop factor = ${dropFactor} drops/mL, time = ${fmt(minutes)} min`,
      `${fmt(volume)} × ${dropFactor} = ${fmt(volume * dropFactor)} drops in total`,
      `${fmt(volume * dropFactor)} ÷ ${fmt(minutes)} min = ${fmt(exact, 2)} drops/min`,
      `Rounded to the nearest whole drop: ${drops} drops/min`,
    ],
    warnings,
    explanation: "The drop factor is printed on the giving set packaging: commonly 20 drops/mL for standard crystalloid sets, 15 for some blood sets and 60 for micro-drip sets. Use the factor of the set you are actually using.",
  };
}

// ---------------------------------------------------------------------------
// 5. Infusion duration
// ---------------------------------------------------------------------------
export function infusionDuration(input: { volume: unknown; rate: unknown }): CalcResult {
  const errors: Record<string, string> = {};
  const volume = read(errors, "volume", input.volume, { label: "volume to infuse" });
  const rate = read(errors, "rate", input.rate, { label: "rate in mL/h" });
  const f = fail(errors);
  if (f) return f;
  const hours = volume / rate;
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return {
    ok: true,
    value: round(hours, 2),
    unit: "hours",
    display: `${h} h ${m} min`,
    formula: "Time (hours) = Volume (mL) ÷ Rate (mL/h)",
    steps: [
      `${fmt(volume)} mL ÷ ${fmt(rate)} mL/h = ${fmt(hours, 4)} h`,
      `${fmt(hours, 4)} h × 60 = ${totalMinutes} minutes (rounded)`,
      `${totalMinutes} minutes = ${h} h ${m} min`,
    ],
    warnings: [],
    explanation: "Dividing the volume by the hourly rate gives the time in hours. Multiply the part after the decimal point by 60 to get minutes.",
  };
}

// ---------------------------------------------------------------------------
// 6. Weight-based dose
// ---------------------------------------------------------------------------
export function weightBasedDose(input: {
  dosePerKg: unknown;
  weightKg: unknown;
  dosesPerDay?: unknown;
  maxDose?: unknown;
  unit?: string;
}): CalcResult {
  const errors: Record<string, string> = {};
  const perKg = read(errors, "dosePerKg", input.dosePerKg, { label: "dose per kilogram" });
  const weight = read(errors, "weightKg", input.weightKg, { label: "weight in kilograms", max: 400 });
  const hasDivide = input.dosesPerDay !== undefined && String(input.dosesPerDay).trim() !== "";
  const dosesPerDay = hasDivide ? read(errors, "dosesPerDay", input.dosesPerDay, { label: "number of doses a day", integer: true, max: 24 }) : 1;
  const hasMax = input.maxDose !== undefined && String(input.maxDose).trim() !== "";
  const maxDose = hasMax ? read(errors, "maxDose", input.maxDose, { label: "maximum dose" }) : null;
  const f = fail(errors);
  if (f) return f;
  const unit = input.unit || "mg";
  const total = perKg * weight;
  const perDose = total / dosesPerDay;
  const steps = [`${fmt(perKg)} ${unit}/kg × ${fmt(weight)} kg = ${fmt(total, 4)} ${unit}`];
  if (hasDivide) steps.push(`${fmt(total, 4)} ${unit} ÷ ${dosesPerDay} doses = ${fmt(perDose, 4)} ${unit} per dose`);
  const warnings: string[] = [];
  if (maxDose !== null && perDose > maxDose) {
    warnings.push(`This is more than the maximum of ${fmt(maxDose)} ${unit} you entered. Do not give it: check with the prescriber.`);
  }
  if (weight < 3 || weight > 200) warnings.push("Check the weight: it is outside the usual range, and was it measured today in kilograms?");
  return {
    ok: true,
    value: round(perDose, 2),
    unit,
    display: `${fmt(perDose)} ${unit}${hasDivide ? " per dose" : ""}`,
    formula: hasDivide
      ? "Dose = (Dose per kg × Weight in kg) ÷ Number of doses a day"
      : "Dose = Dose per kg × Weight in kg",
    steps,
    warnings,
    explanation:
      "Check whether the prescribed dose per kilogram is per dose or per day before using this. Weight should be recent and in kilograms.",
  };
}

// ---------------------------------------------------------------------------
// 7. Unit conversions
// ---------------------------------------------------------------------------
// Mass units share one base (micrograms), so body weight in kilograms or pounds
// converts to grams and smaller units too.
export const CONVERSION_UNITS = {
  kg: { group: "mass", toBase: 1_000_000_000, label: "kilograms (kg)" },
  lb: { group: "mass", toBase: 453_592_370, label: "pounds (lb)" },
  g: { group: "mass", toBase: 1_000_000, label: "grams (g)" },
  mg: { group: "mass", toBase: 1_000, label: "milligrams (mg)" },
  mcg: { group: "mass", toBase: 1, label: "micrograms (mcg)" },
  L: { group: "volume", toBase: 1_000, label: "litres (L)" },
  mL: { group: "volume", toBase: 1, label: "millilitres (mL)" },
} as const;
export type ConversionUnit = keyof typeof CONVERSION_UNITS;

export function convertUnits(input: { value: unknown; from: string; to: string }): CalcResult {
  const errors: Record<string, string> = {};
  const value = read(errors, "value", input.value, { label: "amount to convert", allowZero: true });
  const from = CONVERSION_UNITS[input.from as ConversionUnit];
  const to = CONVERSION_UNITS[input.to as ConversionUnit];
  if (!from) errors.from = "Choose the unit to convert from.";
  if (!to) errors.to = "Choose the unit to convert to.";
  if (from && to && from.group !== to.group) errors.to = `You cannot convert ${from.label} to ${to.label}. Choose units of the same kind.`;
  const f = fail(errors);
  if (f) return f;
  const factor = from!.toBase / to!.toBase;
  const result = value * factor;
  return {
    ok: true,
    value: round(result, 6),
    unit: input.to,
    display: `${fmt(result, 6)} ${input.to}`,
    formula: `${input.to} = ${input.from} × ${fmt(factor, 6)}`,
    steps: [
      factor >= 1
        ? `1 ${input.from} = ${fmt(factor, 6)} ${input.to}`
        : `1 ${input.to} = ${fmt(1 / factor, 6)} ${input.from}`,
      `${fmt(value, 6)} ${input.from} × ${fmt(factor, 6)} = ${fmt(result, 6)} ${input.to}`,
    ],
    warnings:
      input.to === "mcg" || input.from === "mcg"
        ? ["Write 'micrograms' in full on charts. The abbreviations mcg and µg are easily misread."]
        : [],
    explanation: "Moving to a smaller unit makes the number bigger (multiply); moving to a larger unit makes it smaller (divide). Each step between kg, g, mg and mcg is a factor of 1000, and 1 lb is 0.45359237 kg.",
  };
}

// ---------------------------------------------------------------------------
// 8. Fluid balance
// ---------------------------------------------------------------------------
export function fluidBalance(input: { intake: unknown[]; output: unknown[] }): CalcResult {
  const errors: Record<string, string> = {};
  const parse = (list: unknown[], key: string, label: string) =>
    list
      .map((raw, i) => ({ raw, i }))
      .filter(({ raw }) => !(raw === "" || raw === undefined || raw === null))
      .map(({ raw, i }) => read(errors, `${key}.${i}`, raw, { label: `${label} amount ${i + 1}`, allowZero: true, max: 20000 }));
  const intake = parse(input.intake ?? [], "intake", "intake");
  const output = parse(input.output ?? [], "output", "output");
  if (!intake.length && !output.length) errors.form = "Enter at least one intake or output amount.";
  const f = fail(errors);
  if (f) return f;
  const totalIn = intake.reduce((a, b) => a + b, 0);
  const totalOut = output.reduce((a, b) => a + b, 0);
  const balance = totalIn - totalOut;
  const sign = balance > 0 ? "+" : "";
  return {
    ok: true,
    value: round(balance, 0),
    unit: "mL",
    display: `${sign}${fmt(balance, 0)} mL`,
    formula: "Balance = Total intake − Total output",
    steps: [
      `Total intake = ${intake.length ? intake.map((n) => fmt(n, 0)).join(" + ") : "0"} = ${fmt(totalIn, 0)} mL`,
      `Total output = ${output.length ? output.map((n) => fmt(n, 0)).join(" + ") : "0"} = ${fmt(totalOut, 0)} mL`,
      `${fmt(totalIn, 0)} − ${fmt(totalOut, 0)} = ${sign}${fmt(balance, 0)} mL`,
    ],
    warnings: ["Insensible losses (sweat, breathing) are not measured here. Follow your chart's instructions on what to include."],
    explanation:
      balance > 0
        ? "A positive balance means more fluid went in than came out over this period."
        : balance < 0
          ? "A negative balance means more fluid came out than went in over this period."
          : "Intake and output are equal over this period.",
  };
}

// ---------------------------------------------------------------------------
// 9. BMI
// ---------------------------------------------------------------------------
export function bmi(input: { weightKg: unknown; heightCm: unknown }): CalcResult {
  const errors: Record<string, string> = {};
  const weight = read(errors, "weightKg", input.weightKg, { label: "weight in kilograms", max: 400 });
  const height = read(errors, "heightCm", input.heightCm, { label: "height in centimetres", min: 30, max: 260 });
  const f = fail(errors);
  if (f) return f;
  const m = height / 100;
  const value = weight / (m * m);
  const category =
    value < 18.5 ? "underweight" : value < 25 ? "a healthy weight range" : value < 30 ? "overweight" : "obesity";
  return {
    ok: true,
    value: round(value, 1),
    unit: "kg/m²",
    display: `${fmt(value, 1)} kg/m²`,
    formula: "BMI = Weight (kg) ÷ (Height (m) × Height (m))",
    steps: [
      `Height = ${fmt(height)} cm = ${fmt(m, 2)} m`,
      `${fmt(m, 2)} × ${fmt(m, 2)} = ${fmt(m * m, 4)} m²`,
      `${fmt(weight)} kg ÷ ${fmt(m * m, 4)} m² = ${fmt(value, 2)} kg/m²`,
      `Using the WHO adult categories, ${fmt(value, 1)} falls in ${category}.`,
    ],
    warnings: [
      "Adult categories only. Do not use them for children, teenagers or in pregnancy, and BMI does not account for muscle mass or body shape. Some guidelines use lower cut-offs for some populations.",
    ],
    explanation: "BMI is a screening measure that compares weight with height. It is not a diagnosis.",
  };
}

// ---------------------------------------------------------------------------
// 10. Percentage
// ---------------------------------------------------------------------------
export function percentage(input: { mode: "what_percent" | "percent_of"; a: unknown; b: unknown }): CalcResult {
  const errors: Record<string, string> = {};
  if (input.mode === "what_percent") {
    const part = read(errors, "a", input.a, { label: "part", allowZero: true });
    const whole = read(errors, "b", input.b, { label: "whole" });
    const f = fail(errors);
    if (f) return f;
    const pct = (part / whole) * 100;
    return {
      ok: true,
      value: round(pct, 2),
      unit: "%",
      display: `${fmt(pct)}%`,
      formula: "Percentage = (Part ÷ Whole) × 100",
      steps: [`${fmt(part)} ÷ ${fmt(whole)} = ${fmt(part / whole, 4)}`, `${fmt(part / whole, 4)} × 100 = ${fmt(pct, 2)}%`],
      warnings: [],
      explanation: "A percentage is a part out of 100.",
    };
  }
  if (input.mode === "percent_of") {
    const pct = read(errors, "a", input.a, { label: "percentage", allowZero: true, max: 100000 });
    const whole = read(errors, "b", input.b, { label: "amount", allowZero: true });
    const f = fail(errors);
    if (f) return f;
    const result = (pct / 100) * whole;
    return {
      ok: true,
      value: round(result, 2),
      unit: "",
      display: fmt(result, 4),
      formula: "Result = (Percentage ÷ 100) × Amount",
      steps: [`${fmt(pct)} ÷ 100 = ${fmt(pct / 100, 4)}`, `${fmt(pct / 100, 4)} × ${fmt(whole)} = ${fmt(result, 4)}`],
      warnings: [],
      explanation:
        "For solution strengths, a w/v percentage means grams per 100 mL: for example 5% glucose has 5 g in every 100 mL.",
    };
  }
  return { ok: false, errors: { mode: "Choose what you want to work out." } };
}

// ---------------------------------------------------------------------------
// 11. Infusion dose rate (continuous infusions on a pump)
// ---------------------------------------------------------------------------
/**
 * Dose-rate units for continuous infusions. `amount` is the unit the drug in
 * the bag is measured in; `perKg` says whether the dose is per kilogram of
 * body weight; `perMinutes` turns the dose into an hourly amount.
 */
export const DOSE_RATE_UNITS = {
  "mcg/kg/min": { amount: "mcg", perKg: true, perMinute: true, label: "micrograms per kg per minute" },
  "mcg/min": { amount: "mcg", perKg: false, perMinute: true, label: "micrograms per minute" },
  "mcg/kg/h": { amount: "mcg", perKg: true, perMinute: false, label: "micrograms per kg per hour" },
  "mg/kg/h": { amount: "mg", perKg: true, perMinute: false, label: "milligrams per kg per hour" },
  "mg/h": { amount: "mg", perKg: false, perMinute: false, label: "milligrams per hour" },
  "units/kg/h": { amount: "units", perKg: true, perMinute: false, label: "units per kg per hour" },
  "units/h": { amount: "units", perKg: false, perMinute: false, label: "units per hour" },
} as const;
export type DoseRateUnit = keyof typeof DOSE_RATE_UNITS;

/** Units the amount of drug in the bag or syringe can be given in. */
export const BAG_AMOUNT_UNITS = ["mg", "mcg", "units"] as const;
export type BagAmountUnit = (typeof BAG_AMOUNT_UNITS)[number];

const MCG_PER: Record<"mg" | "mcg", number> = { mg: 1000, mcg: 1 };

const HIGH_ALERT_WARNING =
  "Continuous infusions such as insulin, heparin and vasoactive drugs are high-alert medicines. Check the prescription, the concentration on the label and the pump setting with a second qualified person, as your policy requires.";

/**
 * Works out a pump rate in mL/h from a prescribed dose rate ("rate" mode), or
 * the dose a running pump is giving ("dose" mode). The drug's concentration
 * comes from the amount in the bag or syringe and its total volume.
 */
export function infusionDoseRate(input: {
  mode: "rate" | "dose";
  doseUnit: string;
  dose?: unknown;
  rateMlH?: unknown;
  weightKg?: unknown;
  amount: unknown;
  amountUnit: string;
  volumeMl: unknown;
}): CalcResult {
  const errors: Record<string, string> = {};
  const spec = DOSE_RATE_UNITS[input.doseUnit as DoseRateUnit];
  if (!spec) errors.doseUnit = "Choose the dose unit.";
  const amountUnit = (BAG_AMOUNT_UNITS as readonly string[]).includes(input.amountUnit) ? (input.amountUnit as BagAmountUnit) : null;
  if (!amountUnit) errors.amountUnit = "Choose the unit of the drug in the bag or syringe.";
  if (spec && amountUnit && (spec.amount === "units") !== (amountUnit === "units")) {
    errors.amountUnit =
      spec.amount === "units"
        ? "The dose is in units, so enter the amount in the bag in units too."
        : "The dose is by weight (mg or micrograms), so enter the amount in the bag in mg or micrograms too.";
  }
  const amount = read(errors, "amount", input.amount, { label: "amount of drug in the bag or syringe" });
  const volume = read(errors, "volumeMl", input.volumeMl, { label: "total volume in mL", max: 5000 });
  const weight = spec?.perKg ? read(errors, "weightKg", input.weightKg, { label: "weight in kilograms", max: 400 }) : null;
  let value = NaN;
  if (input.mode === "rate") value = read(errors, "dose", input.dose, { label: "prescribed dose" });
  else if (input.mode === "dose") value = read(errors, "rateMlH", input.rateMlH, { label: "pump rate in mL/h", max: 2000 });
  else errors.mode = "Choose what you want to work out.";
  const f = fail(errors);
  if (f) return f;

  const s = spec!;
  const bagUnit = amountUnit!;
  // Concentration in the dose's own amount unit per mL (mcg, mg or units per mL).
  const amountInDoseUnit = s.amount === "units" ? amount : (amount * MCG_PER[bagUnit as "mg" | "mcg"]) / MCG_PER[s.amount];
  const concentration = amountInDoseUnit / volume;
  const factor = (s.perKg ? weight! : 1) * (s.perMinute ? 60 : 1);
  const weightText = s.perKg ? ` × ${fmt(weight!)} kg` : "";
  const minuteText = s.perMinute ? " × 60 min/h" : "";
  const warnings = [HIGH_ALERT_WARNING];
  if (s.perKg && (weight! < 3 || weight! > 200)) warnings.push("Check the weight: it is outside the usual range, and was it measured in kilograms?");

  const concentrationSteps = [
    `Concentration = ${fmt(amount)} ${bagUnit} in ${fmt(volume)} mL` +
      (s.amount !== "units" && bagUnit !== s.amount ? ` = ${fmt(amountInDoseUnit, 4)} ${s.amount} in ${fmt(volume)} mL` : ""),
    `${fmt(amountInDoseUnit, 4)} ${s.amount} ÷ ${fmt(volume)} mL = ${fmt(concentration, 4)} ${s.amount}/mL`,
  ];

  if (input.mode === "rate") {
    const hourly = value * factor;
    const rate = hourly / concentration;
    if (rate > 500) warnings.push("A pump rate above 500 mL/h is unusual for a continuous drug infusion. Check the dose unit, the weight and the concentration.");
    if (rate < 0.1) warnings.push("The rate is under 0.1 mL/h, below what most pumps can deliver accurately. Check the figures, or whether a more dilute solution is used.");
    return {
      ok: true,
      value: round(rate, 2),
      unit: "mL/h",
      display: `${fmt(rate, 2)} mL/h`,
      formula: "Rate (mL/h) = Dose per hour ÷ Concentration (amount per mL)",
      steps: [
        ...concentrationSteps,
        `Dose per hour = ${fmt(value)} ${input.doseUnit}${weightText}${minuteText} = ${fmt(hourly, 4)} ${s.amount}/h`,
        `${fmt(hourly, 4)} ${s.amount}/h ÷ ${fmt(concentration, 4)} ${s.amount}/mL = ${fmt(rate, 4)} mL/h`,
      ],
      warnings,
      explanation:
        "First find how much drug is in each millilitre, then how much drug the patient needs each hour. Dividing the hourly dose by the amount in each millilitre gives the pump rate.",
    };
  }

  const hourly = value * concentration;
  const dose = hourly / factor;
  return {
    ok: true,
    value: round(dose, 4),
    unit: input.doseUnit,
    display: `${fmt(dose, 3)} ${input.doseUnit}`,
    formula: "Dose = (Rate (mL/h) × Concentration) ÷ (weight and minutes, if the dose unit uses them)",
    steps: [
      ...concentrationSteps,
      `Drug per hour = ${fmt(value)} mL/h × ${fmt(concentration, 4)} ${s.amount}/mL = ${fmt(hourly, 4)} ${s.amount}/h`,
      s.perKg || s.perMinute
        ? `${fmt(hourly, 4)} ${s.amount}/h ÷ (${[s.perKg ? `${fmt(weight!)} kg` : "", s.perMinute ? "60 min/h" : ""].filter(Boolean).join(" × ")}) = ${fmt(dose, 4)} ${input.doseUnit}`
        : `Dose = ${fmt(dose, 4)} ${input.doseUnit}`,
    ],
    warnings,
    explanation:
      "The pump rate times the amount of drug in each millilitre gives the drug per hour. Dividing by the weight (and by 60 for a per-minute dose) puts it in the prescribed unit, so you can compare it with the prescription.",
  };
}
