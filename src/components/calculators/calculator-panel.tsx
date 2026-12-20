"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, Calculator, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import {
  BAG_AMOUNT_UNITS,
  bmi,
  CONVERSION_UNITS,
  convertUnits,
  DOSE_RATE_UNITS,
  dropsPerMinute,
  fluidBalance,
  infusionDoseRate,
  infusionDuration,
  ivFlowRate,
  liquidDose,
  percentage,
  STANDARD_DROP_FACTORS,
  tabletDose,
  weightBasedDose,
  type CalcResult,
  type ConversionUnit,
  type DoseRateUnit,
} from "@/lib/calculators";

type CalcId = "tablet" | "liquid" | "flow" | "drops" | "duration" | "infusion" | "weight" | "convert" | "fluid" | "bmi" | "percent";

const CALCS: { id: CalcId; name: string; kind: "Medication" | "IV and fluids" | "General" }[] = [
  { id: "tablet", name: "Tablet dose", kind: "Medication" },
  { id: "liquid", name: "Liquid medication", kind: "Medication" },
  { id: "weight", name: "Weight-based dose", kind: "Medication" },
  { id: "flow", name: "IV flow rate (mL/h)", kind: "IV and fluids" },
  { id: "drops", name: "Drops per minute", kind: "IV and fluids" },
  { id: "duration", name: "Infusion duration", kind: "IV and fluids" },
  { id: "infusion", name: "Drug infusion rate (dose to mL/h)", kind: "IV and fluids" },
  { id: "fluid", name: "Fluid balance", kind: "IV and fluids" },
  { id: "convert", name: "Unit conversion", kind: "General" },
  { id: "bmi", name: "BMI", kind: "General" },
  { id: "percent", name: "Percentage", kind: "General" },
];

const DOSE_UNITS = ["mg", "g", "micrograms", "units", "mmol"];
const DEFAULTS: Record<string, string> = {
  doseUnit: "mg",
  dropFactor: "20",
  from: "mg",
  to: "mcg",
  mode: "what_percent",
  infusionMode: "rate",
  doseRateUnit: "mcg/kg/min",
  amountUnit: "mg",
};

function NumberInput({
  id, label, value, onChange, error, unit, hint,
}: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; unit?: ReactNode; hint?: ReactNode }) {
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint}>
      <div className="flex items-center gap-2">
        <Input id={id} inputMode="decimal" autoComplete="off" value={value} invalid={Boolean(error)} onChange={(e) => onChange(e.target.value)} />
        {unit ? <span className="shrink-0 text-sm text-slate-600">{unit}</span> : null}
      </div>
    </Field>
  );
}

function Result({ result }: { result: CalcResult | null }) {
  if (!result) return null;
  if (!result.ok) {
    return (
      <FormAlert>
        {result.errors.form ?? "Check the highlighted fields."}
      </FormAlert>
    );
  }
  return (
    <section aria-live="polite" aria-label="Result" className="space-y-4 rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-teal-800">Result</p>
        <p className="text-3xl font-bold text-navy-900">{result.display}</p>
      </div>
      <div>
        <p className="text-sm font-semibold text-navy-900">Formula</p>
        <p className="font-mono text-sm text-slate-800">{result.formula}</p>
        <p className="mt-1 text-xs text-slate-500">Standard textbook formula. Your institution&apos;s protocol may set different rounding or methods.</p>
      </div>
      <div>
        <p className="text-sm font-semibold text-navy-900">Working</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-800">
          {result.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </div>
      {result.warnings.length ? (
        <ul className="space-y-1">
          {result.warnings.map((w, i) => (
            <li key={i} className="flex gap-2 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {w}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-sm text-slate-700">{result.explanation}</p>
    </section>
  );
}

export function CalculatorPanel() {
  const [active, setActive] = useState<CalcId>("tablet");
  const [v, setV] = useState<Record<string, string>>(DEFAULTS);
  const [intake, setIntake] = useState<string[]>([""]);
  const [output, setOutput] = useState<string[]>([""]);
  const [customDrop, setCustomDrop] = useState(false);
  const [result, setResult] = useState<CalcResult | null>(null);

  const set = (key: string) => (value: string) => setV((prev) => ({ ...prev, [key]: value }));
  const err = (key: string) => (result && !result.ok ? result.errors[key] : undefined);
  const doseUnit = v.doseUnit ?? "mg";

  function choose(id: CalcId) {
    setActive(id);
    setResult(null);
    setV(DEFAULTS);
    setIntake([""]);
    setOutput([""]);
    setCustomDrop(false);
  }

  function calculate(e: FormEvent) {
    e.preventDefault();
    const r: CalcResult = (() => {
      switch (active) {
        case "tablet": return tabletDose({ desired: v.desired, stock: v.stock, unit: doseUnit });
        case "liquid": return liquidDose({ desired: v.desired, stock: v.stock, volume: v.volume, unit: doseUnit });
        case "weight": return weightBasedDose({ dosePerKg: v.dosePerKg, weightKg: v.weightKg, dosesPerDay: v.dosesPerDay, maxDose: v.maxDose, unit: doseUnit });
        case "flow": return ivFlowRate({ volume: v.volume, hours: v.hours, minutes: v.minutes });
        case "drops": return dropsPerMinute({ volume: v.volume, minutes: v.minutesTotal, dropFactor: v.dropFactor });
        case "duration": return infusionDuration({ volume: v.volume, rate: v.rate });
        case "infusion":
          return infusionDoseRate({
            mode: v.infusionMode === "dose" ? "dose" : "rate",
            doseUnit: v.doseRateUnit ?? "",
            dose: v.dose,
            rateMlH: v.rateMlH,
            weightKg: v.weightKg,
            amount: v.amount,
            amountUnit: v.amountUnit ?? "",
            volumeMl: v.volumeMl,
          });
        case "fluid": return fluidBalance({ intake, output });
        case "convert": return convertUnits({ value: v.value, from: v.from ?? "", to: v.to ?? "" });
        case "bmi": return bmi({ weightKg: v.weightKg, heightCm: v.heightCm });
        case "percent": return percentage({ mode: v.mode === "percent_of" ? "percent_of" : "what_percent", a: v.a, b: v.b });
      }
    })();
    setResult(r);
  }

  const unitSelect = (
    <Field label="Dose unit" htmlFor="dose-unit" hint="Use the same unit for the dose and the stock.">
      <Select id="dose-unit" value={doseUnit} onChange={(e) => set("doseUnit")(e.target.value)}>
        {DOSE_UNITS.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </Select>
    </Field>
  );

  const listEditor = (label: string, list: string[], setList: (l: string[]) => void, key: string) => (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-navy-900">{label} (mL)</legend>
      {list.map((val, i) => (
        <div key={i} className="flex items-end gap-2">
          <div className="flex-1">
            <NumberInput id={`${key}-${i}`} label={`${label} ${i + 1}`} value={val} error={err(`${key}.${i}`)} onChange={(x) => setList(list.map((o, j) => (j === i ? x : o)))} unit="mL" />
          </div>
          {list.length > 1 ? (
            <Button variant="ghost" size="sm" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} icon={<Trash2 className="size-4" aria-hidden />} onClick={() => setList(list.filter((_, j) => j !== i))}>
              Remove
            </Button>
          ) : null}
        </div>
      ))}
      {list.length < 30 ? (
        <Button variant="secondary" size="sm" icon={<Plus className="size-4" aria-hidden />} onClick={() => setList([...list, ""])}>
          Add {label.toLowerCase()}
        </Button>
      ) : null}
    </fieldset>
  );

  const fields: Record<CalcId, ReactNode> = {
    tablet: (
      <>
        {unitSelect}
        <NumberInput id="desired" label="Prescribed dose" value={v.desired ?? ""} onChange={set("desired")} error={err("desired")} unit={doseUnit} />
        <NumberInput id="stock" label="Strength of one tablet" value={v.stock ?? ""} onChange={set("stock")} error={err("stock")} unit={`${doseUnit} per tablet`} />
      </>
    ),
    liquid: (
      <>
        {unitSelect}
        <NumberInput id="desired" label="Prescribed dose" value={v.desired ?? ""} onChange={set("desired")} error={err("desired")} unit={doseUnit} />
        <NumberInput id="stock" label="Amount of medicine in the stock" value={v.stock ?? ""} onChange={set("stock")} error={err("stock")} unit={doseUnit} />
        <NumberInput id="volume" label="Volume that amount is in" value={v.volume ?? ""} onChange={set("volume")} error={err("volume")} unit="mL" hint="For example 125 mg in 5 mL: enter 125 above and 5 here." />
      </>
    ),
    weight: (
      <>
        {unitSelect}
        <NumberInput id="dosePerKg" label="Dose per kilogram" value={v.dosePerKg ?? ""} onChange={set("dosePerKg")} error={err("dosePerKg")} unit={`${doseUnit}/kg`} />
        <NumberInput id="weightKg" label="Weight" value={v.weightKg ?? ""} onChange={set("weightKg")} error={err("weightKg")} unit="kg" />
        <NumberInput id="dosesPerDay" label="Divide into this many doses a day (optional)" value={v.dosesPerDay ?? ""} onChange={set("dosesPerDay")} error={err("dosesPerDay")} hint="Only if the dose per kilogram is a daily total." />
        <NumberInput id="maxDose" label="Maximum single dose (optional)" value={v.maxDose ?? ""} onChange={set("maxDose")} error={err("maxDose")} unit={doseUnit} hint="From the prescription or formulary, to check against." />
      </>
    ),
    flow: (
      <>
        <NumberInput id="volume" label="Volume to infuse" value={v.volume ?? ""} onChange={set("volume")} error={err("volume")} unit="mL" />
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberInput id="hours" label="Hours" value={v.hours ?? ""} onChange={set("hours")} error={err("hours")} unit="h" />
          <NumberInput id="minutes" label="Extra minutes (optional)" value={v.minutes ?? ""} onChange={set("minutes")} error={err("minutes")} unit="min" />
        </div>
      </>
    ),
    drops: (
      <>
        <NumberInput id="volume" label="Volume to infuse" value={v.volume ?? ""} onChange={set("volume")} error={err("volume")} unit="mL" />
        <NumberInput id="minutesTotal" label="Time" value={v.minutesTotal ?? ""} onChange={set("minutesTotal")} error={err("minutes")} unit="minutes" hint="Hours × 60. For example 8 hours is 480 minutes." />
        <Field label="Drop factor of the giving set" htmlFor="drop-factor-choice" hint="Printed on the giving set packaging. Use the set you are actually using.">
          <Select
            id="drop-factor-choice"
            value={customDrop ? "custom" : v.dropFactor}
            onChange={(e) => {
              if (e.target.value === "custom") {
                setCustomDrop(true);
                set("dropFactor")("");
              } else {
                setCustomDrop(false);
                set("dropFactor")(e.target.value);
              }
            }}
          >
            {STANDARD_DROP_FACTORS.map((d) => (
              <option key={d} value={String(d)}>
                {d} drops/mL{d === 60 ? " (micro-drip)" : d === 20 ? " (common standard set)" : ""}
              </option>
            ))}
            <option value="custom">Other (enter it)</option>
          </Select>
        </Field>
        {customDrop ? (
          <NumberInput id="dropFactor" label="Drop factor" value={v.dropFactor ?? ""} onChange={set("dropFactor")} error={err("dropFactor")} unit="drops/mL" />
        ) : err("dropFactor") ? (
          <p className="text-sm text-red-700">{err("dropFactor")}</p>
        ) : null}
      </>
    ),
    duration: (
      <>
        <NumberInput id="volume" label="Volume to infuse" value={v.volume ?? ""} onChange={set("volume")} error={err("volume")} unit="mL" />
        <NumberInput id="rate" label="Rate" value={v.rate ?? ""} onChange={set("rate")} error={err("rate")} unit="mL/h" />
      </>
    ),
    infusion: (
      <>
        <Field label="What do you want to work out?" htmlFor="infusion-mode">
          <Select id="infusion-mode" value={v.infusionMode} onChange={(e) => set("infusionMode")(e.target.value)}>
            <option value="rate">The pump rate (mL/h) for a prescribed dose</option>
            <option value="dose">The dose a running pump is giving</option>
          </Select>
        </Field>
        <Field label="Dose unit" htmlFor="dose-rate-unit" hint="As written on the prescription.">
          <Select id="dose-rate-unit" value={v.doseRateUnit} onChange={(e) => set("doseRateUnit")(e.target.value)}>
            {(Object.keys(DOSE_RATE_UNITS) as DoseRateUnit[]).map((u) => (
              <option key={u} value={u}>
                {u} ({DOSE_RATE_UNITS[u].label})
              </option>
            ))}
          </Select>
        </Field>
        {v.infusionMode === "dose" ? (
          <NumberInput id="rateMlH" label="Pump rate" value={v.rateMlH ?? ""} onChange={set("rateMlH")} error={err("rateMlH")} unit="mL/h" />
        ) : (
          <NumberInput id="dose" label="Prescribed dose" value={v.dose ?? ""} onChange={set("dose")} error={err("dose")} unit={v.doseRateUnit} />
        )}
        {DOSE_RATE_UNITS[v.doseRateUnit as DoseRateUnit]?.perKg ? (
          <NumberInput id="weightKg" label="Weight" value={v.weightKg ?? ""} onChange={set("weightKg")} error={err("weightKg")} unit="kg" />
        ) : null}
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <NumberInput id="amount" label="Amount of drug in the bag or syringe" value={v.amount ?? ""} onChange={set("amount")} error={err("amount")} />
          <Field label="Unit" htmlFor="amount-unit" error={err("amountUnit")}>
            <Select id="amount-unit" value={v.amountUnit} onChange={(e) => set("amountUnit")(e.target.value)}>
              {BAG_AMOUNT_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u === "mcg" ? "micrograms" : u}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <NumberInput id="volumeMl" label="Total volume of the bag or syringe" value={v.volumeMl ?? ""} onChange={set("volumeMl")} error={err("volumeMl")} unit="mL" hint="For example 400 mg in 250 mL: enter 400 mg above and 250 here." />
      </>
    ),
    fluid: (
      <div className="grid gap-6 md:grid-cols-2">
        {listEditor("Intake", intake, setIntake, "intake")}
        {listEditor("Output", output, setOutput, "output")}
      </div>
    ),
    convert: (
      <>
        <NumberInput id="value" label="Amount" value={v.value ?? ""} onChange={set("value")} error={err("value")} />
        <div className="grid gap-3 sm:grid-cols-2">
          {(["from", "to"] as const).map((k) => (
            <Field key={k} label={k === "from" ? "From" : "To"} htmlFor={`unit-${k}`} error={err(k)}>
              <Select id={`unit-${k}`} value={v[k]} onChange={(e) => set(k)(e.target.value)}>
                {(Object.keys(CONVERSION_UNITS) as ConversionUnit[]).map((u) => (
                  <option key={u} value={u}>
                    {CONVERSION_UNITS[u].label}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </div>
      </>
    ),
    bmi: (
      <>
        <NumberInput id="weightKg" label="Weight" value={v.weightKg ?? ""} onChange={set("weightKg")} error={err("weightKg")} unit="kg" />
        <NumberInput id="heightCm" label="Height" value={v.heightCm ?? ""} onChange={set("heightCm")} error={err("heightCm")} unit="cm" />
      </>
    ),
    percent: (
      <>
        <Field label="What do you want to work out?" htmlFor="percent-mode">
          <Select id="percent-mode" value={v.mode} onChange={(e) => set("mode")(e.target.value)}>
            <option value="what_percent">What percentage one number is of another</option>
            <option value="percent_of">A percentage of an amount</option>
          </Select>
        </Field>
        <NumberInput id="a" label={v.mode === "percent_of" ? "Percentage" : "Part"} value={v.a ?? ""} onChange={set("a")} error={err("a")} unit={v.mode === "percent_of" ? "%" : undefined} />
        <NumberInput id="b" label={v.mode === "percent_of" ? "Amount" : "Whole"} value={v.b ?? ""} onChange={set("b")} error={err("b")} />
      </>
    ),
  };

  const groups = ["Medication", "IV and fluids", "General"] as const;
  const current = CALCS.find((c) => c.id === active)!;

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <nav aria-label="Calculators" className="space-y-4">
        {groups.map((g) => (
          <div key={g}>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{g}</p>
            <ul className="space-y-1">
              {CALCS.filter((c) => c.kind === g).map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => choose(c.id)}
                    aria-current={active === c.id ? "page" : undefined}
                    className={cn(
                      "w-full rounded-lg px-3 py-2 text-left text-sm",
                      active === c.id ? "bg-navy-900 font-medium text-white" : "text-slate-700 hover:bg-slate-100",
                    )}
                  >
                    {c.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-5">
        <form onSubmit={calculate} noValidate className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5" key={active}>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-navy-900">
            <Calculator className="size-5 text-teal-600" aria-hidden />
            {current.name}
          </h2>
          {fields[active]}
          <Button type="submit">Calculate</Button>
        </form>
        <Result result={result} />
      </div>
    </div>
  );
}
