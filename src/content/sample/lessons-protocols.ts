/**
 * SAMPLE protocol lessons for exam revision: emergencies and treatments that
 * Ghana's nursing licensing examinations commonly test.
 *
 * Unlike the other sample lessons, these give doses, because the protocols
 * are the point. Every figure comes from the guideline named in the lesson's
 * references, read on 20 December 2026, and each lesson says where sources
 * disagree. They are for revision, not prescribing: guidelines change, and the
 * current Ghana Standard Treatment Guidelines, the prescription and local
 * protocol always come first. Where a Ghana source could not be checked, the
 * lesson says so. Like all sample content they stay labelled until a qualified
 * reviewer has checked them.
 */
import type { SampleLesson } from "./lessons";

type Section = { heading: string; paragraphs?: string[]; list?: string[]; ordered?: boolean };
type Spec = Omit<SampleLesson, "html" | "activities"> & { sections: Section[]; activities?: SampleLesson["activities"] };

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function item(text: string): string {
  const i = text.indexOf(": ");
  return i > 0 && i < 60 ? `<strong>${esc(text.slice(0, i))}:</strong> ${esc(text.slice(i + 2))}` : esc(text);
}

const CHECK_NOTE =
  "Revision material, not prescribing guidance. Figures come from the sources listed below as read on 20 December 2026. Check them against the current Ghana Standard Treatment Guidelines, the prescription and your facility's protocol before any clinical use.";

function build(spec: Spec): SampleLesson {
  const sections: Section[] = [...spec.sections, { heading: "Before you rely on this", paragraphs: [CHECK_NOTE] }];
  const html = sections
    .map((s) => {
      const parts = [`<h2 id="${slug(s.heading)}">${esc(s.heading)}</h2>`];
      for (const p of s.paragraphs ?? []) parts.push(`<p>${esc(p)}</p>`);
      if (s.list?.length) {
        const tag = s.ordered ? "ol" : "ul";
        parts.push(`<${tag}>${s.list.map((li) => `<li>${item(li)}</li>`).join("")}</${tag}>`);
      }
      return parts.join("\n");
    })
    .join("\n");
  const { sections: _s, activities, ...rest } = spec;
  void _s;
  return {
    ...rest,
    html,
    activities: activities ?? [
      {
        kind: "practice",
        title: "Say it without notes",
        body: `Close the lesson and write out the key steps of "${spec.title.toLowerCase()}" from memory, with every dose and time. Then check your answer against the lesson and the current Ghana Standard Treatment Guidelines.`,
      },
    ],
  };
}

const source = (title: string, publisher: string, url: string) => ({ title, publisher, url });

export const protocolLessons: SampleLesson[] = [
  build({
    subject: "emergency-nursing",
    module: 1,
    slug: "anaphylaxis-emergency-treatment",
    title: "Anaphylaxis: recognition and intramuscular adrenaline",
    summary: "Recognising anaphylaxis and giving the first-line treatment, intramuscular adrenaline, at the right dose for age.",
    minutes: 12,
    isFree: true,
    sections: [
      {
        heading: "Recognising anaphylaxis",
        paragraphs: [
          "Anaphylaxis is a severe, life-threatening allergic reaction. Suspect it when a problem with the airway (swelling of the throat or tongue, hoarse voice, stridor), breathing (wheeze, breathlessness, low oxygen saturation) or circulation (low blood pressure, signs of shock, collapse) starts suddenly, usually after exposure to a trigger such as a medicine, food or insect sting. Skin changes such as hives or flushing are common but can be absent.",
        ],
      },
      {
        heading: "First actions",
        ordered: true,
        list: [
          "Call for help: summon the emergency team and stay with the patient.",
          "Remove the trigger if you can, for example stop an infusion of the suspected medicine.",
          "Give intramuscular adrenaline at once: it is the first-line treatment and must not be delayed for other drugs.",
          "Position the patient: lying flat with legs raised if they are faint or hypotensive, sitting up if breathing is difficult; never make them stand or walk.",
          "Give high-flow oxygen and assess with the ABCDE approach.",
          "Repeat intramuscular adrenaline after 5 minutes if the patient is not improving.",
        ],
      },
      {
        heading: "Intramuscular adrenaline dose by age",
        paragraphs: [
          "Use adrenaline 1 mg/mL (1:1000). Inject into the anterolateral aspect of the middle third of the thigh. Doses from the Resuscitation Council UK 2021 algorithm:",
        ],
        list: [
          "Adult and child over 12 years: 500 micrograms IM (0.5 mL).",
          "Child 6 to 12 years: 300 micrograms IM (0.3 mL).",
          "Child 6 months to 6 years: 150 micrograms IM (0.15 mL).",
          "Child under 6 months: 100 to 150 micrograms IM (0.1 to 0.15 mL).",
        ],
      },
      {
        heading: "When it isn't improving",
        paragraphs: [
          "Anaphylaxis that does not improve after two doses of intramuscular adrenaline is called refractory anaphylaxis and needs expert help, such as an adrenaline infusion given by a critical care team. Antihistamines and steroids are not first-line treatments and never replace adrenaline.",
          "Source check: the doses above are from the Resuscitation Council UK 2021 algorithm. The anaphylaxis section of the Ghana Standard Treatment Guidelines (2017) could not be read online when this lesson was written; check it before an examination.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Anaphylaxis", definition: "A severe, life-threatening, generalised allergic reaction with airway, breathing or circulation problems." },
      { term: "1:1000 adrenaline", definition: "Adrenaline at 1 mg per mL, the strength used for intramuscular injection in anaphylaxis." },
      { term: "Refractory anaphylaxis", definition: "Anaphylaxis that persists despite two doses of intramuscular adrenaline." },
    ],
    concepts: [
      { title: "Adrenaline first", body: "Adrenaline reverses airway swelling, bronchospasm and low blood pressure. Every minute of delay matters." },
      { title: "Thigh, not arm", body: "The anterolateral thigh gives reliable intramuscular absorption." },
    ],
    theories: [],
    clinicalApplications:
      "Ten minutes into an intravenous antibiotic, a patient becomes breathless, wheezy and hypotensive. Stop the infusion, call for help, give adrenaline 500 micrograms (0.5 mL of 1 mg/mL) into the thigh, lie the patient flat with legs raised if they can breathe, give oxygen, and repeat the adrenaline after 5 minutes if there is no improvement.",
    revisionNotes: "IM adrenaline 1 mg/mL into the thigh. Over 12 years 0.5 mL; 6 to 12 years 0.3 mL; 6 months to 6 years 0.15 mL; under 6 months 0.1 to 0.15 mL. Repeat after 5 minutes.",
    references: [
      source("Anaphylaxis algorithm (2021)", "Resuscitation Council UK", "https://www.resus.org.uk/sites/default/files/2021-04/Anaphylaxis%20algorithm%202021.pdf"),
      source("Emergency treatment of anaphylaxis: guidance page", "Resuscitation Council UK", "https://www.resus.org.uk/anaphylaxis/"),
    ],
  }),

  build({
    subject: "emergency-nursing",
    module: 2,
    slug: "burns-first-aid-and-fluids",
    title: "Burns: first aid, size and fluid resuscitation",
    summary: "Cooling a burn correctly, estimating its size with the rule of nines, and the Parkland formula for fluids.",
    minutes: 15,
    isFree: true,
    sections: [
      {
        heading: "First aid",
        list: [
          "Stop the burning: remove the person from the source, and remove clothing and jewellery near the burn unless stuck to it.",
          "Cool the burn: with cool running water for 20 minutes, as soon as possible and up to 3 hours after the injury. Never use ice or iced water.",
          "Keep the person warm: cool the burn, not the patient, to avoid hypothermia, especially in children.",
          "Cover: loosely with cling film or a clean, non-fluffy dressing.",
          "Seek care: for large, deep, facial, hand, foot, genital, electrical or chemical burns, and burns in young children.",
        ],
      },
      {
        heading: "Estimating burn size: rule of nines (adults)",
        paragraphs: ["Count only partial-thickness and full-thickness burns, not simple redness. In adults:"],
        list: [
          "Head and neck: 9%.",
          "Each arm and hand: 9%.",
          "Each leg and foot: 18%.",
          "Front of the trunk: 18%.",
          "Back of the trunk: 18%.",
          "Genital area: 1%.",
        ],
      },
      {
        heading: "Children",
        paragraphs: [
          "A child's head is larger and legs smaller in proportion, so the adult rule of nines overestimates or underestimates burns in children. Use a paediatric Lund and Browder chart. For small or scattered burns, the patient's palm with fingers is about 1% of their body surface area.",
        ],
      },
      {
        heading: "Fluid resuscitation: the Parkland formula",
        paragraphs: [
          "Formal fluid resuscitation is usually started when burns cover more than 15% of body surface area in adults, or more than 10% in children.",
          "Parkland formula: 4 mL × weight (kg) × % burn = fluid (Hartmann's solution) for the first 24 hours. Give half in the first 8 hours, counted from the time of the burn, not from arrival, and the other half over the next 16 hours.",
          "Worked example: a 70 kg adult with 30% burns needs 4 × 70 × 30 = 8,400 mL in 24 hours: 4,200 mL in the first 8 hours from the time of the burn, then 4,200 mL over 16 hours.",
          "Titrate to urine output, aiming for 0.5 to 1 mL/kg/hour in adults, so monitor it hourly, usually with a urinary catheter.",
          "Source check: the Parkland formula is the classic examination answer. Some newer guidance, including the American Burn Association and Médecins Sans Frontières, starts at 2 mL/kg/% instead of 4, to avoid giving too much fluid. Follow your unit's protocol. The burns section of the Ghana Standard Treatment Guidelines (2017) could not be read online when this lesson was written.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Total body surface area (TBSA)", definition: "The skin surface of the whole body; burn size is given as a percentage of it." },
      { term: "Parkland formula", definition: "4 mL × kg × % burn of crystalloid in 24 hours, half in the first 8 hours from the time of injury." },
      { term: "Lund and Browder chart", definition: "A chart that adjusts body-part percentages for age, used to size burns in children." },
    ],
    concepts: [
      { title: "The clock starts at the burn", body: "If a patient arrives 2 hours after the burn, the first half of the fluid must go in over the remaining 6 hours." },
      { title: "Urine output guides fluids", body: "The formula is a starting point; adjust to the patient's urine output and condition." },
    ],
    theories: [],
    clinicalApplications:
      "A 60 kg woman arrives 2 hours after a 25% scald. Parkland gives 4 × 60 × 25 = 6,000 mL in 24 hours. Half (3,000 mL) is due in the first 8 hours from the burn, so it runs over the 6 hours left: 500 mL/hour. Then 3,000 mL over 16 hours, about 188 mL/hour, adjusted to her urine output.",
    revisionNotes: "Cool 20 minutes with running water, no ice. Rule of nines: head 9, each arm 9, each leg 18, front 18, back 18, genitals 1. Parkland 4 × kg × %, half in 8 h from the burn. Adults over 15%, children over 10%.",
    references: [
      source("First aid infographics (2021)", "European Resuscitation Council", "https://www.cprguidelines.eu/assets/other-documents/FirstAid-Infographics.pdf"),
      source("First aid clinical practice guidelines (2018)", "British Burn Association", "https://www.salisbury.nhs.uk/media/kgklfbxt/british-burn-association-first-aid-clinical-practice-guidelines.pdf"),
      source("Guideline for the management of adult burns (v1.0, 2018)", "NHS Scotland COBIS", "https://www.nn.nhs.scot/cobis//wp-content/uploads/sites/9/2018/10/2018-Adult-Burns-Poster-FINAL-v1.0.pdf"),
      source("Burns clinical practice guideline", "Royal Children's Hospital Melbourne", "https://www.rch.org.au/clinicalguide/guideline_index/burns/"),
    ],
  }),

  build({
    subject: "midwifery",
    module: 2,
    slug: "eclampsia-and-magnesium-sulfate",
    title: "Severe pre-eclampsia and eclampsia: magnesium sulfate",
    summary: "Giving magnesium sulfate by the WHO-recommended regimens, monitoring for toxicity and treating it.",
    minutes: 15,
    isFree: true,
    sections: [
      {
        heading: "Why magnesium sulfate",
        paragraphs: [
          "Magnesium sulfate is the drug of choice to prevent and treat eclamptic fits. The World Health Organization recommends the full intravenous or intramuscular regimens. Where the full regimen cannot be given, WHO advises giving the loading dose and transferring the woman immediately to a higher-level facility.",
        ],
      },
      {
        heading: "Regimens",
        list: [
          "Loading dose (both regimens): 4 g of 20% magnesium sulfate IV over 5 to 20 minutes.",
          "Pritchard (intramuscular): with the IV loading dose, give 10 g IM (5 g by deep IM injection into each buttock); then 5 g IM every 4 hours into alternate buttocks.",
          "Zuspan (intravenous): after the loading dose, 1 g per hour by IV infusion.",
          "If fits recur: after 15 minutes, give 2 g of 20% magnesium sulfate IV over 5 minutes.",
          "Duration: continue for 24 hours after the birth or the last fit, whichever is later.",
        ],
      },
      {
        heading: "Monitoring before every dose",
        paragraphs: ["Check before each maintenance dose, and withhold or delay it if:"],
        list: [
          "Respiratory rate: below 16 breaths per minute.",
          "Patellar (knee) reflexes: absent.",
          "Urine output: below 30 mL per hour over the preceding 4 hours.",
        ],
      },
      {
        heading: "Toxicity and its antidote",
        paragraphs: [
          "If breathing is depressed or stops, help ventilation and give the antidote: calcium gluconate 1 g (10 mL of 10% solution) IV slowly. Keep it ready, with a bag-valve-mask, wherever magnesium sulfate is given.",
          "Source check: the regimen and monitoring figures above follow the WHO-based Helping Mothers Survive checklist (Jhpiego, 2017) and a published review of the regimens. Thresholds differ slightly between sources: Médecins Sans Frontières, for example, treats a respiratory rate below 12 as depression. WHO's own manual could not be opened when this lesson was written, and the eclampsia section of the Ghana Standard Treatment Guidelines (2017) could not be read online; check both.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Eclampsia", definition: "Seizures in a woman with pre-eclampsia, not caused by another condition." },
      { term: "Pritchard regimen", definition: "4 g IV plus 10 g IM loading, then 5 g IM every 4 hours." },
      { term: "Zuspan regimen", definition: "4 g IV loading, then 1 g per hour IV." },
    ],
    concepts: [
      { title: "Three checks", body: "Breathing, reflexes and urine output before every dose: magnesium is cleared by the kidneys and builds up when urine output falls." },
      { title: "Antidote ready", body: "Calcium gluconate reverses magnesium's effect on breathing; it should be at the bedside." },
    ],
    theories: [],
    clinicalApplications:
      "Four hours after her loading dose, a woman on the Pritchard regimen has a respiratory rate of 18, brisk reflexes, but has passed 80 mL of urine in 4 hours. Her urine output is below 30 mL/hour, so withhold the next 5 g dose, inform the midwife in charge or doctor, and review her fluid balance.",
    revisionNotes: "Load 4 g IV over 5 to 20 min (plus 10 g IM for Pritchard). Maintain 5 g IM 4-hourly or 1 g/h IV for 24 h after birth or last fit. Withhold if RR below 16, reflexes absent, urine below 30 mL/h. Antidote calcium gluconate 1 g IV slowly.",
    references: [
      source("WHO recommendations for prevention and treatment of pre-eclampsia and eclampsia (2011), via BIGG-REC", "World Health Organization", "https://bigg-rec.bvsalud.org/en/recommendations/c1f576dfda0f692631c644ff8f676d85467c3044"),
      source("MgSO4 dosing and monitoring checklist (Helping Mothers Survive, 2017)", "Jhpiego", "https://unhcr.org/uk/sites/uk/files/legacy-pdf/5e0f626c4.pdf"),
      source("Magnesium sulfate regimens review (JOGC, 2014)", "Gordon et al.", "https://openaccess.sgul.ac.uk/107525/1/gordon-%20jogc%20-%20mgso4%20regimen%20review%20-%202014.pdf"),
    ],
  }),

  build({
    subject: "midwifery",
    module: 2,
    slug: "postpartum-haemorrhage-prevention-and-first-response",
    title: "Postpartum haemorrhage: oxytocin, tranexamic acid and the first-response bundle",
    summary: "Preventing PPH with oxytocin for every birth, and the WHO first-response bundle when bleeding starts.",
    minutes: 15,
    isFree: true,
    sections: [
      {
        heading: "Prevention for every birth",
        paragraphs: [
          "WHO recommends oxytocin 10 IU IM or IV as the uterotonic to prevent postpartum haemorrhage for all births, given in the third stage of labour as part of its active management.",
        ],
      },
      {
        heading: "Recognising PPH early",
        paragraphs: [
          "Measure blood loss rather than estimating it, for example with a calibrated drape. WHO's 2025 consolidated PPH guideline advises acting when blood loss reaches 300 mL with any abnormal vital sign, or 500 mL. Remember the four causes: Tone, Trauma, Tissue and Thrombin.",
        ],
      },
      {
        heading: "First-response bundle",
        paragraphs: ["Start all of these together, within 15 minutes of diagnosing PPH:"],
        list: [
          "Uterine massage: rub up a contraction.",
          "Oxytocic: for example oxytocin 10 IU IV, then an oxytocin infusion as your protocol states.",
          "Tranexamic acid: 1 g IV over 10 minutes, within 3 hours of the birth. A second 1 g dose is given if bleeding continues after 30 minutes or restarts within 24 hours. Do not start it more than 3 hours after the birth.",
          "IV fluids: crystalloid to restore circulation.",
          "Examine: check the genital tract for tears and the placenta for completeness.",
          "Escalate: call for senior help if bleeding continues.",
        ],
      },
      {
        heading: "Source check",
        paragraphs: [
          "From WHO's 2018 uterotonics recommendation, its 2017 tranexamic acid recommendation and its 2023 first-response bundle recommendation, all carried into the WHO/FIGO/ICM consolidated PPH guideline of October 2025. WHO also allows heat-stable carbetocin where oxytocin's quality can't be assured. Ghana's own PPH protocol was not checked for this lesson.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Postpartum haemorrhage", definition: "Excessive bleeding after birth; WHO's 2025 guideline acts at 300 mL with an abnormal vital sign, or 500 mL." },
      { term: "Active management of the third stage", definition: "Giving a uterotonic after the birth, with controlled cord traction and uterine checks, to prevent PPH." },
      { term: "Tranexamic acid", definition: "A medicine that slows the breakdown of clots, given IV within 3 hours of birth for PPH." },
    ],
    concepts: [
      { title: "Time matters for tranexamic acid", body: "It helps most when given early; after 3 hours from birth it is not recommended." },
      { title: "A bundle, not a sequence", body: "The first-response steps are started together, not one after another." },
    ],
    theories: [],
    clinicalApplications:
      "Forty minutes after a birth, a woman has lost 350 mL and her pulse is 115. This meets the trigger. Call for help, massage the uterus, give oxytocin and tranexamic acid 1 g IV over 10 minutes, start IV fluids, and examine for tears, all within 15 minutes.",
    revisionNotes: "Prevent: oxytocin 10 IU IM/IV for every birth. Treat: massage, oxytocic, tranexamic acid 1 g IV over 10 min within 3 h of birth, fluids, examine, escalate. Act at 300 mL plus an abnormal sign, or 500 mL.",
    references: [
      source("WHO recommendations: uterotonics for the prevention of PPH (2018), via BIGG-REC", "World Health Organization", "https://bigg-rec.bvsalud.org/en/recommendations/f3b251dad9b454d826a21d1ae42055ff3255b63d"),
      source("WHO recommendation on tranexamic acid for PPH (2017), via BIGG-REC", "World Health Organization", "https://bigg-rec.bvsalud.org/en/recommendations/1637cea0608fd02b3d2d1938260ca7d19b3503d0"),
      source("Tranexamic acid briefer (2017)", "WHO and MCSP", "https://www.mcsprogram.org/wp-content/uploads/2017/11/WHO-TXA-Briefer-A4.pdf"),
      source("WHO recommendation on a first-response treatment bundle for PPH (2023), via BIGG-REC", "World Health Organization", "https://bigg-rec.bvsalud.org/en/recommendations/63ccc4add31e6492570e7d65fe418818b0adb381"),
      source("New recommendations to help end deaths from postpartum haemorrhage (news release, 5 October 2025)", "World Health Organization", "https://www.who.int/news/item/05-10-2025-global-health-agencies-issue-new-recommendations-to-help-end-deaths-from-postpartum-haemorrhage"),
    ],
  }),

  build({
    subject: "paediatric-nursing",
    module: 1,
    slug: "malaria-treatment-in-ghana",
    title: "Malaria treatment in Ghana: ACTs and artesunate",
    summary: "Ghana's first-line treatments for uncomplicated malaria, and injectable and rectal artesunate for severe malaria.",
    minutes: 15,
    isFree: true,
    sections: [
      {
        heading: "Uncomplicated malaria",
        paragraphs: [
          "Confirm malaria with a rapid diagnostic test or microscopy before treating. Ghana's national guideline selects three artemisinin-based combination therapies (ACTs) as first-line treatment for uncomplicated malaria:",
        ],
        list: ["Artesunate-amodiaquine.", "Artemether-lumefantrine.", "Dihydroartemisinin-piperaquine."],
      },
      {
        heading: "Pregnancy",
        paragraphs: [
          "Ghana's 2014 guideline uses oral quinine in the first trimester, and artesunate-amodiaquine or artemether-lumefantrine in the second and third trimesters. WHO guidance on the first trimester has changed since then, so check the current national guideline.",
        ],
      },
      {
        heading: "Severe malaria",
        list: [
          "Injectable artesunate: 2.4 mg/kg IV (or IM) on admission (time 0), then at 12 and 24 hours, then once a day until the patient can take oral medicine.",
          "Children under 20 kg: WHO now recommends a higher dose of 3 mg/kg per dose. Ghana's 2014 guideline uses 2.4 mg/kg for everyone.",
          "Completing treatment: give at least 24 hours of injectable artesunate, then a full 3-day course of an oral ACT.",
          "Pre-referral rectal artesunate: a single dose of 10 mg/kg when injectable treatment isn't available, then refer urgently. WHO limits it to children under 6 years.",
        ],
      },
      {
        heading: "Nursing care in severe malaria",
        list: [
          "Check blood glucose: hypoglycaemia is common, especially in children and pregnant women.",
          "Watch for danger signs: convulsions, reduced consciousness, breathing difficulty, inability to drink, severe anaemia and dark urine.",
          "Monitor fluid balance: record intake and output.",
          "Teach: finish the whole ACT course and sleep under an insecticide-treated net.",
        ],
      },
      {
        heading: "Source check",
        paragraphs: [
          "Ghana figures are from the Ministry of Health's Guidelines for Case Management of Malaria in Ghana, 3rd edition (2014), the newest edition found. The National Malaria Elimination Strategic Plan 2024–2028 commits to using multiple first-line therapies but names no new first-line drug. WHO figures are from its current malaria guidelines (2023 and 2025 recommendations). Where Ghana and WHO differ, follow the current national guideline and your facility.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "ACT", definition: "Artemisinin-based combination therapy: an artemisinin with a longer-acting partner drug." },
      { term: "Severe malaria", definition: "Malaria with signs of organ dysfunction, such as impaired consciousness, convulsions, severe anaemia or respiratory distress." },
    ],
    concepts: [
      { title: "Test before treating", body: "Treat confirmed malaria; a negative test means looking for another cause of fever." },
      { title: "Artesunate saves lives", body: "Injectable artesunate is the treatment of choice for severe malaria in adults and children." },
    ],
    theories: [],
    clinicalApplications:
      "A 4-year-old weighing 15 kg has severe malaria. Under WHO's current guidance, each artesunate dose is 3 mg/kg = 45 mg, at 0, 12 and 24 hours, then daily until she can take an oral ACT for 3 days. Ghana's 2014 guideline would give 2.4 mg/kg = 36 mg; follow the current national guideline and the prescription.",
    revisionNotes: "Uncomplicated: AS-AQ, AL or DHA-PPQ. Severe: artesunate 2.4 mg/kg (WHO: 3 mg/kg if under 20 kg) at 0, 12, 24 h then daily, then full 3-day ACT. Pre-referral rectal artesunate 10 mg/kg.",
    references: [
      source("Guidelines for case management of malaria in Ghana, 3rd edition (2014)", "Ministry of Health, Ghana", "https://medbox.org/index.php/dl/5e148832db60a2044c2d1f3c"),
      source("National Malaria Elimination Strategic Plan 2024–2028", "National Malaria Elimination Programme, Ghana", "https://mesamalaria.org/wp-content/uploads/2024/02/NMEP-STRATEGIC-PLAN-2024-2028.pdf"),
      source("WHO malaria guidelines: treating severe malaria, via BIGG-REC", "World Health Organization", "https://bigg-rec.bvsalud.org/en/recommendations/ea1c316de8d59bb258de9c9b3f416549f71ca2cb"),
      source("WHO malaria guidelines: artesunate dose in children under 20 kg, via BIGG-REC", "World Health Organization", "https://bigg-rec.bvsalud.org/en/recommendations/6d0ed04c2d4e4d42eec76f35684ed1cfa8cf208a"),
      source("WHO malaria guidelines: pre-referral rectal artesunate, via BIGG-REC", "World Health Organization", "https://bigg-rec.bvsalud.org/en/recommendations/676ecf2992de8e0120dde45023f95077e0d90f09"),
    ],
  }),

  build({
    subject: "paediatric-nursing",
    module: 2,
    slug: "diarrhoea-ors-and-zinc",
    title: "Diarrhoea in children: ORS and zinc",
    summary: "Low-osmolarity ORS by treatment plan, and zinc dosing for children with diarrhoea.",
    minutes: 12,
    isFree: true,
    sections: [
      {
        heading: "Zinc",
        list: [
          "Children 6 months and older: 20 mg once a day for 10 to 14 days.",
          "Infants under 6 months: 10 mg once a day for 10 to 14 days.",
        ],
        paragraphs: ["Zinc shortens the episode and lowers the chance of diarrhoea in the following months, so give the full course even after the diarrhoea stops."],
      },
      {
        heading: "Plan A: no dehydration (treat at home)",
        paragraphs: ["Give extra fluid, continue feeding (including breastfeeding), give zinc, and teach the danger signs that mean returning at once. After each loose stool, give ORS:"],
        list: ["Under 2 years: 50 to 100 mL.", "2 years and older: 100 to 200 mL."],
      },
      {
        heading: "Plan B: some dehydration (treat at the facility)",
        paragraphs: [
          "Give ORS over 4 hours: about 75 mL × weight (kg). Ghana's Standard Treatment Guidelines list the amounts by weight: under 6 kg 200 to 400 mL; 6 to under 10 kg 400 to 700 mL; 10 to under 12 kg 700 to 900 mL; 12 to 19 kg 900 to 1,400 mL. Reassess after 4 hours and choose the plan again.",
        ],
      },
      {
        heading: "Plan C: severe dehydration",
        paragraphs: [
          "Severe dehydration needs IV fluids straight away, following the Plan C protocol in IMNCI and the Ghana Standard Treatment Guidelines, or urgent referral with ORS sips on the way if IV fluids can't be given.",
        ],
      },
      {
        heading: "Source check",
        paragraphs: [
          "Zinc and Plan A and B figures are from the WHO/UNICEF joint statement on the clinical management of acute diarrhoea (2004) and the Ghana Standard Treatment Guidelines, 7th edition (2017), which agree. Use low-osmolarity ORS.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Low-osmolarity ORS", definition: "Oral rehydration salts with reduced glucose and sodium (245 mOsm/L), recommended by WHO and UNICEF." },
      { term: "IMNCI", definition: "Integrated Management of Neonatal and Childhood Illness: the assessment and treatment approach used for sick children in Ghana." },
    ],
    concepts: [
      { title: "Keep feeding", body: "Continuing food and breastfeeding during diarrhoea prevents malnutrition and helps recovery." },
      { title: "Antibiotics rarely", body: "Most childhood diarrhoea doesn't need antibiotics; give them only for specific causes such as bloody diarrhoea or cholera, as guidelines state." },
    ],
    theories: [],
    clinicalApplications:
      "An 18-month-old weighing 11 kg has some dehydration. Plan B: 75 × 11 = 825 mL of ORS over 4 hours (Ghana's table gives 700 to 900 mL for 10 to under 12 kg), then reassess. Start zinc 20 mg daily for 10 to 14 days.",
    revisionNotes: "Zinc 20 mg/day (10 mg if under 6 months) for 10 to 14 days. Plan A ORS after each stool: under 2 years 50 to 100 mL, 2 years and over 100 to 200 mL. Plan B 75 mL/kg over 4 hours.",
    references: [
      source("Clinical management of acute diarrhoea: WHO/UNICEF joint statement (2004)", "World Health Organization and UNICEF", "https://stg.nutritioncluster.net/sites/nutritioncluster.com/files/2019-12/WHO_FCH_CAH_04.71.pdf"),
      source("Standard Treatment Guidelines, 7th edition (2017)", "Ministry of Health, Ghana National Drugs Programme", "https://medbox.org/index.php/dl/618e883ca0d467358178bb72"),
    ],
  }),

  build({
    subject: "maternal-and-child-health",
    module: 2,
    slug: "ghana-immunisation-schedule",
    title: "Ghana's routine childhood immunisation schedule",
    summary: "Which vaccines a child receives under Ghana's Expanded Programme on Immunisation, and when.",
    minutes: 12,
    isFree: true,
    sections: [
      {
        heading: "The schedule",
        list: [
          "At birth: BCG, oral polio vaccine dose 0 (OPV0) and hepatitis B birth dose.",
          "6, 10 and 14 weeks: OPV 1 to 3, pentavalent (DPT-HepB-Hib) 1 to 3, pneumococcal (PCV) 1 to 3 and rotavirus 1 to 3.",
          "14 weeks: inactivated polio vaccine (IPV) 1.",
          "6 months: malaria vaccine 1, and vitamin A.",
          "7 months: malaria vaccine 2 and IPV 2.",
          "9 months: measles-rubella 1, yellow fever and malaria vaccine 3.",
          "18 months: measles-rubella 2, meningococcal A (MenA) and malaria vaccine 4, with vitamin A and an insecticide-treated net.",
        ],
      },
      {
        heading: "Notes",
        list: [
          "Malaria vaccine: introduced in phases since 2019, so availability can depend on the district.",
          "HPV vaccine: for girls at 9 years; the Ghana Health Service listed its introduction as planned for 2025.",
          "Tetanus-diphtheria (Td): given to women of childbearing age and in pregnancy on a separate schedule.",
          "Missed doses: catch up at the next visit rather than restarting a series.",
        ],
      },
      {
        heading: "The nurse's role",
        list: [
          "Check the child health record book: at every contact, and give any vaccine that is due.",
          "Keep the cold chain: store vaccines at 2 to 8 °C and check vaccine vial monitors.",
          "Explain: what each vaccine prevents and the common minor reactions, and record every dose.",
        ],
      },
      {
        heading: "Source check",
        paragraphs: [
          "This schedule is from the Ghana Health Service immunisation page as read in December 2026. Part of that page's text was hard to read, and the schedule could not be confirmed on WHO's immunisation data portal, so check it against a current child health record book or your district's EPI schedule before an examination.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "EPI", definition: "Expanded Programme on Immunisation: the national programme that delivers routine vaccines." },
      { term: "Pentavalent vaccine", definition: "One injection protecting against diphtheria, pertussis, tetanus, hepatitis B and Haemophilus influenzae type b." },
      { term: "Cold chain", definition: "The system that keeps vaccines at the right temperature from the factory to the child." },
    ],
    concepts: [
      { title: "Every contact counts", body: "Any visit to a health facility is a chance to check and complete a child's vaccinations." },
    ],
    theories: [],
    clinicalApplications:
      "A mother brings her 10-week-old for a weighing. The record shows BCG and OPV0 at birth and the 6-week vaccines. Give OPV 2, pentavalent 2, PCV 2 and rotavirus 2 today, record them, and book the 14-week visit, when IPV 1 is added.",
    revisionNotes: "Birth: BCG, OPV0, HepB. 6, 10, 14 weeks: OPV, Penta, PCV, Rota. 14 weeks: IPV1. 6, 7, 9, 18 months: malaria vaccine 1 to 4. 9 months: MR1, yellow fever. 18 months: MR2, MenA.",
    references: [source("Expanded Programme on Immunisation", "Ghana Health Service", "https://ghs.gov.gh/immunisation")],
  }),

  build({
    subject: "critical-care-nursing",
    module: 0,
    slug: "glasgow-coma-scale",
    title: "The Glasgow Coma Scale",
    summary: "Scoring eye, verbal and motor responses, and what a falling score means.",
    minutes: 10,
    isFree: true,
    sections: [
      {
        heading: "The three components",
        list: [
          "Eye opening (1 to 4): 4 spontaneous; 3 to sound (verbal command); 2 to pressure; 1 none.",
          "Verbal response (1 to 5): 5 oriented; 4 confused; 3 words; 2 sounds; 1 none.",
          "Motor response (1 to 6): 6 obeys commands; 5 localising; 4 normal flexion (withdrawal); 3 abnormal flexion; 2 extension; 1 none.",
        ],
      },
      {
        heading: "Scoring and reporting",
        paragraphs: [
          "The total runs from 3 to 15. Report the three parts as well as the total, for example E3 V4 M6 = 13, because the parts carry more information than the sum. If a part can't be tested, for example speech in a patient with a tracheal tube, record it as not testable rather than scoring 1.",
          "A score of 8 or less generally means coma; the patient may not be able to protect their airway and needs urgent senior review. In head injury, NICE (NG232, 2023) says to reassess urgently after a drop of 1 point in the GCS lasting at least 30 minutes (giving most weight to a 1-point drop in the motor score), any drop of 3 or more in the eye or verbal score, or 2 or more in the motor score. Escalate a falling score as your facility's policy says.",
        ],
      },
      {
        heading: "Giving a stimulus",
        paragraphs: [
          "If there's no response to speech, use pressure, such as at the fingertip, the trapezius or the supraorbital notch. The current official GCS guidance strongly discourages rubbing the sternum with the knuckles. The newer wording also says 'to pressure' instead of 'to pain'.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Glasgow Coma Scale", definition: "A scale from 3 to 15 for level of consciousness, from eye, verbal and motor responses." },
      { term: "Localising", definition: "Moving a hand towards the site of a stimulus, above the clavicle, to remove it." },
    ],
    concepts: [
      { title: "Trends matter", body: "A single score tells you less than how it changes over time." },
      { title: "Motor score is the strongest guide", body: "The best motor response is the part most closely linked to outcome after head injury." },
    ],
    theories: [{ name: "Teasdale and Jennett (1974)", summary: "The authors who first described the Glasgow Coma Scale in The Lancet." }],
    clinicalApplications:
      "A patient opens their eyes when you speak, is confused, and pushes your hand away from a supraorbital pressure: E3 V4 M5 = 12. An hour later they only open their eyes to pressure and moan: E2 V2 M5 = 9, a fall of 3 points, so reassess and escalate at once.",
    revisionNotes: "E4 V5 M6, total 3 to 15. 8 or less = coma, protect the airway. Report the parts. Reassess urgently after a sustained 1-point drop, especially in the motor score.",
    references: [
      source("The Glasgow structured approach to assessment of the Glasgow Coma Scale", "Glasgow Coma Scale (Teasdale et al.)", "https://glasgowcomascale.org/gcs-aid/"),
      source("Glasgow Coma Scale table", "MSD Manual Professional Edition", "https://www.msdmanuals.com/professional/multimedia/table/glasgow-coma-scale"),
      source("Head injury: assessment and early management (NG232, 2023)", "NICE", "https://www.nice.org.uk/guidance/ng232/chapter/recommendations"),
    ],
  }),
];
