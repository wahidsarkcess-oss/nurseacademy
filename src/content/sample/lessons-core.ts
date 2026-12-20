/**
 * SAMPLE lessons, one for each subject that had none, written for NurseAcademy
 * as study material. Not official Nursing and Midwifery Council of Ghana
 * content. Check every lesson against your course notes, current textbooks
 * and local protocols before relying on it. No lesson gives medicine doses.
 */
import type { SampleLesson } from "./lessons";

type Section = { heading: string; paragraphs?: string[]; list?: string[]; ordered?: boolean };
type Spec = Omit<SampleLesson, "html" | "activities"> & {
  sections: Section[];
  activities?: SampleLesson["activities"];
};

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Bold text before the first colon of a list item, if there is one. */
function item(text: string): string {
  const i = text.indexOf(": ");
  return i > 0 && i < 60 ? `<strong>${esc(text.slice(0, i))}:</strong> ${esc(text.slice(i + 2))}` : esc(text);
}

function build(spec: Spec): SampleLesson {
  const html = spec.sections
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
  const { sections: _sections, activities, ...rest } = spec;
  void _sections;
  return {
    ...rest,
    html,
    activities: activities ?? [
      {
        kind: "reflection",
        title: "Link it to practice",
        body: `Think of a patient or situation from your clinical placement where "${spec.title.toLowerCase()}" applied. Write three sentences on what you observed and what you would do differently now.`,
      },
    ],
  };
}

const textbook = (title: string, publisher: string) => ({ title, publisher });

export const coreSampleLessons: SampleLesson[] = [
  build({
    subject: "medical-surgical-nursing",
    module: 0,
    slug: "preoperative-preparation",
    title: "Pre-operative preparation",
    summary: "Getting a patient physically and emotionally ready for surgery, and the checks that prevent avoidable harm.",
    minutes: 14,
    isFree: true,
    sections: [
      {
        heading: "Why preparation matters",
        paragraphs: [
          "Good pre-operative care lowers the risk of complications such as aspiration, infection, wrong-site surgery and anxiety-related delays. The nurse coordinates information between the patient, surgeon, anaesthetist and theatre team.",
        ],
      },
      {
        heading: "Pre-operative assessment",
        list: [
          "History: previous surgery and anaesthesia, chronic illness, allergies, current medicines and herbal remedies.",
          "Baseline observations: temperature, pulse, respirations, blood pressure, oxygen saturation, weight and, where relevant, blood glucose.",
          "Investigations: as ordered, for example full blood count, blood group and cross-match, urea and electrolytes.",
          "Psychological state: fears, understanding of the operation and support at home.",
        ],
      },
      {
        heading: "Day-of-surgery checks",
        ordered: true,
        list: [
          "Identity band correct and legible; allergy status recorded.",
          "Consent signed by the patient and the surgeon after the procedure was explained.",
          "Fasting confirmed according to the hospital's anaesthesia guideline.",
          "Operation site marked by the surgical team where required.",
          "Jewellery, dentures, prostheses and nail varnish removed or recorded.",
          "Pre-operative checklist completed and signed before transfer.",
        ],
      },
      {
        heading: "Health education",
        paragraphs: [
          "Teach deep breathing, coughing with wound support, leg exercises and early mobilisation before surgery, when the patient is calm and able to practise. Explain what to expect on waking: drips, drains, pain relief and how to ask for help.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Informed consent", definition: "Agreement given voluntarily by a competent person after receiving enough information about the procedure, its risks, benefits and alternatives." },
      { term: "Fasting (nil by mouth)", definition: "A period without food or fluids before anaesthesia to reduce the risk of aspiration of stomach contents." },
      { term: "Surgical safety checklist", definition: "A structured set of checks done at set points around surgery to confirm patient, procedure, site and equipment." },
    ],
    concepts: [
      { title: "Aspiration risk", body: "Anaesthesia suppresses protective airway reflexes. A full stomach increases the chance that contents enter the lungs, causing pneumonitis." },
      { title: "Anxiety and recovery", body: "High anxiety is linked with more pain and slower recovery. Clear explanations and a chance to ask questions are part of care, not an extra." },
    ],
    theories: [],
    clinicalApplications: "Before transfer to theatre, read the checklist aloud with the receiving nurse, confirm identity with the patient's own words, and report any gaps such as unsigned consent or missing results rather than sending the patient and hoping they will be resolved.",
    revisionNotes: "Assess (history, observations, investigations, anxiety). Prepare (consent, fasting, site marking, remove items). Teach (breathing, coughing, leg exercises). Check and hand over using the checklist.",
    references: [textbook("Brunner & Suddarth's Textbook of Medical-Surgical Nursing", "Wolters Kluwer"), textbook("WHO Surgical Safety Checklist", "World Health Organization")],
  }),
  build({
    subject: "microbiology",
    module: 1,
    slug: "the-chain-of-infection",
    title: "The chain of infection",
    summary: "The six links that let an infection spread, and where nurses can break each one.",
    minutes: 10,
    isFree: true,
    sections: [
      {
        heading: "The six links",
        ordered: true,
        list: [
          "Infectious agent: the micro-organism, such as a bacterium, virus, fungus or parasite.",
          "Reservoir: where it lives and multiplies, such as people, animals, water or equipment.",
          "Portal of exit: how it leaves the reservoir, such as respiratory secretions, blood, faeces or wound discharge.",
          "Mode of transmission: contact, droplet, airborne, vehicle (food, water) or vector (mosquito).",
          "Portal of entry: how it enters a new host, such as broken skin, mucous membranes or a urinary catheter.",
          "Susceptible host: a person whose defences cannot stop the organism.",
        ],
      },
      {
        heading: "Breaking the chain",
        paragraphs: ["Infection prevention works by breaking at least one link. Hand hygiene is the single most effective measure because hands carry organisms between almost every link."],
        list: [
          "Agent: prompt diagnosis and treatment.",
          "Reservoir: cleaning, disinfection and safe waste disposal.",
          "Exit and entry: covering wounds, aseptic technique, safe catheter care.",
          "Transmission: hand hygiene, personal protective equipment, isolation where indicated.",
          "Host: immunisation, nutrition and good management of chronic illness.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Pathogen", definition: "A micro-organism capable of causing disease." },
      { term: "Reservoir", definition: "The place where an infectious agent normally lives and multiplies." },
      { term: "Healthcare-associated infection", definition: "An infection that develops as a result of care in a health facility and was not present on admission." },
    ],
    concepts: [
      { title: "Standard precautions", body: "Measures applied to every patient regardless of diagnosis: hand hygiene, PPE based on risk, safe sharps handling, respiratory hygiene and environmental cleaning." },
      { title: "Invasive devices", body: "Cannulas, catheters and tubes create new portals of entry. Review daily whether each device is still needed." },
    ],
    theories: [],
    clinicalApplications: "When a ward has several patients with diarrhoea, trace the chain: is there a common reservoir (food, equipment), a shared transmission route (hands, commodes) and susceptible hosts (older or immunosuppressed patients)? Report early to the infection prevention lead.",
    revisionNotes: "Agent → reservoir → exit → transmission → entry → host. Break any link. Hand hygiene breaks the most links.",
    references: [textbook("Infection Prevention and Control guidance", "World Health Organization")],
  }),
  build({
    subject: "biochemistry",
    module: 2,
    slug: "ph-and-buffer-systems",
    title: "pH and buffer systems",
    summary: "What pH means, how the body keeps it within a narrow range, and how the lungs and kidneys help.",
    minutes: 12,
    isFree: true,
    sections: [
      {
        heading: "What pH measures",
        paragraphs: [
          "pH describes how acidic or alkaline a solution is, based on its hydrogen ion concentration. Lower pH means more hydrogen ions and more acidity. Normal arterial blood pH is about 7.35 to 7.45; check your laboratory's reference range.",
          "Because the pH scale is logarithmic, a small change in pH represents a large change in hydrogen ion concentration. That is why even small shifts outside the normal range can affect enzymes, the heart and the brain.",
        ],
      },
      {
        heading: "Three lines of defence",
        list: [
          "Chemical buffers: act within seconds. The bicarbonate–carbonic acid system is the main extracellular buffer; proteins and phosphate also buffer.",
          "Respiratory system: acts within minutes. Breathing faster removes carbon dioxide, which raises pH; breathing slower retains it.",
          "Renal system: acts over hours to days. Kidneys excrete hydrogen ions and reabsorb or generate bicarbonate.",
        ],
      },
      {
        heading: "Respiratory and metabolic disturbances",
        paragraphs: [
          "A primary change in carbon dioxide is respiratory (for example, slow breathing after opioid overdose causes respiratory acidosis). A primary change in bicarbonate is metabolic (for example, diabetic ketoacidosis causes metabolic acidosis). The other system then tries to compensate.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Buffer", definition: "A substance that resists a change in pH by taking up or releasing hydrogen ions." },
      { term: "Acidosis", definition: "A process that tends to lower blood pH. If it is not compensated, the pH falls below 7.35, which is called acidaemia." },
      { term: "Compensation", definition: "The response of the lungs or kidneys that moves pH back towards normal after a primary disturbance." },
    ],
    concepts: [
      { title: "Kussmaul breathing", body: "Deep, rapid breathing seen in severe metabolic acidosis as the lungs remove carbon dioxide to compensate." },
      { title: "Why the kidneys are slow", body: "Renal compensation needs changes in transport across tubule cells, so it takes hours to days to reach full effect." },
    ],
    theories: [],
    clinicalApplications: "A patient with diabetes who is breathing deeply and fast, with a fruity smell on the breath, may be compensating for metabolic acidosis. Report urgently and check blood glucose as per protocol.",
    revisionNotes: "pH 7.35–7.45. Buffers: seconds. Lungs (CO₂): minutes. Kidneys (HCO₃⁻, H⁺): hours to days. Primary CO₂ change = respiratory; primary HCO₃⁻ change = metabolic.",
    references: [textbook("Lippincott Illustrated Reviews: Biochemistry", "Wolters Kluwer")],
  }),
  build({
    subject: "maternal-and-child-health",
    module: 0,
    slug: "antenatal-danger-signs",
    title: "Danger signs in pregnancy",
    summary: "The warning signs every pregnant woman and her family should know, and how nurses teach them.",
    minutes: 10,
    isFree: true,
    sections: [
      {
        heading: "Why teach danger signs",
        paragraphs: [
          "Many maternal deaths follow delays: in deciding to seek care, in reaching a facility, and in receiving care. Teaching danger signs at every antenatal visit helps women and families recognise when to come immediately.",
        ],
      },
      {
        heading: "Signs that need urgent care",
        list: [
          "Vaginal bleeding at any stage of pregnancy.",
          "Severe headache, blurred vision or fits.",
          "Swelling of the face and hands with headache or upper abdominal pain.",
          "Fever, or foul-smelling vaginal discharge.",
          "Severe abdominal pain.",
          "Reduced or absent fetal movements later in pregnancy.",
          "Leaking fluid from the vagina before labour.",
          "Difficulty breathing or severe tiredness.",
        ],
      },
      {
        heading: "Birth preparedness",
        paragraphs: ["Help each woman plan where she will give birth, how she will get there, who will accompany her, how she will pay for transport and care, and who could donate blood if needed."],
      },
    ],
    keyDefinitions: [
      { term: "Antenatal care", definition: "Care given to a pregnant woman from conception to the onset of labour." },
      { term: "Pre-eclampsia", definition: "A pregnancy disorder with raised blood pressure, usually after 20 weeks, often with protein in the urine, that can progress to eclampsia (fits)." },
      { term: "Birth preparedness plan", definition: "An agreed plan for where and how a woman will give birth and how she will respond to an emergency." },
    ],
    concepts: [
      { title: "The three delays", body: "Delay in deciding to seek care, delay in reaching care, and delay in receiving adequate care at the facility." },
      { title: "Teach-back", body: "Ask the woman to say the danger signs in her own words to check understanding." },
    ],
    theories: [],
    clinicalApplications: "At each antenatal visit, check blood pressure and ask about headache, vision and swelling. Use pictures or a card in the woman's language and confirm understanding with teach-back.",
    revisionNotes: "Bleeding, severe headache or blurred vision, fits, fever, severe abdominal pain, reduced fetal movement, leaking fluid, breathing difficulty: come now. Plan birth place, transport, money, companion, blood donor.",
    references: [textbook("WHO recommendations on antenatal care for a positive pregnancy experience", "World Health Organization")],
  }),
  build({
    subject: "midwifery",
    module: 0,
    slug: "stages-of-labour",
    title: "The stages of labour",
    summary: "An overview of the first, second, third and fourth stages of labour and the midwife's focus in each.",
    minutes: 14,
    isFree: true,
    sections: [
      {
        heading: "First stage",
        paragraphs: [
          "From the onset of regular contractions that cause cervical change to full dilatation. It has a latent phase and an active phase. Monitor contractions, fetal heart, maternal observations and progress according to your unit's protocol and partograph or labour care guide.",
        ],
      },
      {
        heading: "Second stage",
        paragraphs: ["From full dilatation to birth of the baby. Support the woman's position and pushing, monitor the fetal heart closely, and prepare for the birth and immediate newborn care."],
      },
      {
        heading: "Third stage",
        paragraphs: ["From birth of the baby to delivery of the placenta and membranes. Active management of the third stage, as set out in your national guideline, reduces postpartum haemorrhage. Examine the placenta and membranes for completeness."],
      },
      {
        heading: "Fourth stage",
        paragraphs: ["The first hours after birth. Watch closely for bleeding, check the uterus is firm, monitor observations, support skin-to-skin contact and early breastfeeding."],
      },
    ],
    keyDefinitions: [
      { term: "Full dilatation", definition: "The point at which the cervix is fully open and the baby can pass through." },
      { term: "Partograph", definition: "A graphic record of labour progress and maternal and fetal condition used to detect delay or problems early." },
      { term: "Postpartum haemorrhage", definition: "Excessive bleeding after birth; a leading cause of maternal death worldwide." },
    ],
    concepts: [
      { title: "Respectful maternity care", body: "Dignity, privacy, informed choice and a companion of choice are part of safe labour care." },
      { title: "Uterine tone", body: "A firm, contracted uterus after birth compresses blood vessels at the placental site and limits bleeding." },
    ],
    theories: [],
    clinicalApplications: "After birth, check the uterus and blood loss frequently in the first hours. A soft uterus with heavy bleeding needs immediate action following your PPH protocol and a call for help.",
    revisionNotes: "Stage 1: contractions to full dilatation. Stage 2: full dilatation to baby. Stage 3: baby to placenta. Stage 4: first hours after birth — watch bleeding.",
    references: [textbook("Myles Textbook for Midwives", "Elsevier"), textbook("WHO Labour Care Guide", "World Health Organization")],
  }),
  build({
    subject: "paediatric-nursing",
    module: 0,
    slug: "developmental-milestones",
    title: "Developmental milestones",
    summary: "How children's motor, language and social skills develop, and how to use milestones without over-reading them.",
    minutes: 12,
    isFree: true,
    sections: [
      {
        heading: "Domains of development",
        list: [
          "Gross motor: head control, sitting, crawling, walking, running.",
          "Fine motor: grasping, passing objects between hands, pincer grip, drawing.",
          "Language: cooing, babbling, first words, joining words.",
          "Social and emotional: smiling, recognising carers, playing with others.",
        ],
      },
      {
        heading: "Approximate milestones",
        paragraphs: ["Children vary. These are common ages, not deadlines; use the developmental chart in the child health record your service uses."],
        list: [
          "Around 6 weeks: social smile.",
          "Around 3 to 4 months: good head control.",
          "Around 6 to 9 months: sits without support.",
          "Around 9 to 10 months: pincer grip begins; may say 'mama' or 'dada'.",
          "Around 12 to 18 months: walks independently.",
          "Around 2 years: joins two words.",
        ],
      },
      {
        heading: "Red flags",
        paragraphs: ["Loss of skills already gained, no response to sound, not sitting by about 9 months, or not walking by about 18 months should be referred for assessment."],
      },
    ],
    keyDefinitions: [
      { term: "Milestone", definition: "A skill most children reach within a typical age range." },
      { term: "Developmental delay", definition: "When a child does not reach milestones within the expected range." },
      { term: "Regression", definition: "Loss of a skill a child previously had; always needs assessment." },
    ],
    concepts: [
      { title: "Corrected age", body: "For babies born preterm, assess against age corrected for prematurity in the early years." },
      { title: "Parents as observers", body: "Parents' concerns are often the first sign of a problem and should be taken seriously." },
    ],
    theories: [{ name: "Erikson's psychosocial stages", summary: "Development as a series of stages, each with a central task, such as trust versus mistrust in infancy and autonomy versus shame in toddlerhood." }],
    clinicalApplications: "At child welfare clinic visits, ask open questions about what the child can do now, observe play, and record findings on the growth and development chart.",
    revisionNotes: "Four domains: gross motor, fine motor, language, social. Variation is normal; regression is not. Use corrected age for preterm babies.",
    references: [textbook("Wong's Essentials of Pediatric Nursing", "Elsevier")],
  }),
  build({
    subject: "mental-health-nursing",
    module: 1,
    slug: "therapeutic-communication-skills",
    title: "Therapeutic communication skills",
    summary: "Practical techniques for listening, responding and building trust with people in distress.",
    minutes: 11,
    isFree: true,
    sections: [
      {
        heading: "Purpose",
        paragraphs: ["Therapeutic communication is goal-directed: it helps the person express feelings, feel understood and take part in their own care. It is different from social conversation."],
      },
      {
        heading: "Helpful techniques",
        list: [
          "Active listening: attentive posture, eye contact suited to culture, minimal encouragers.",
          "Open questions: 'How have you been feeling since yesterday?'",
          "Reflecting: repeating the feeling you hear — 'You sound frightened.'",
          "Clarifying: 'Tell me more about what you mean by that.'",
          "Silence: giving time to think.",
          "Summarising: drawing the main points together at the end.",
        ],
      },
      {
        heading: "Responses to avoid",
        list: [
          "False reassurance: 'Everything will be fine.'",
          "Giving advice too early.",
          "Judging or arguing about beliefs.",
          "Changing the subject when feelings become uncomfortable.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Therapeutic relationship", definition: "A professional relationship focused on the needs of the person receiving care." },
      { term: "Empathy", definition: "Understanding another person's experience from their point of view and communicating that understanding." },
      { term: "Boundaries", definition: "The limits that keep the relationship safe and professional." },
    ],
    concepts: [
      { title: "Non-verbal communication", body: "Tone, posture and facial expression carry much of the message. Check that they match your words." },
      { title: "Safety first", body: "If someone speaks about harming themselves or others, stay with them and follow your service's risk procedure." },
    ],
    theories: [{ name: "Peplau's interpersonal relations theory", summary: "Describes the nurse–patient relationship in phases: orientation, working (identification and exploitation) and resolution." }],
    clinicalApplications: "Choose a quiet place, introduce yourself and your role, agree how long you have, and end by summarising and explaining what happens next.",
    revisionNotes: "Listen, ask open questions, reflect, clarify, use silence, summarise. Avoid false reassurance, advice-giving, judging and changing the subject.",
    references: [textbook("Stuart's Principles and Practice of Psychiatric Nursing", "Elsevier")],
  }),
  build({
    subject: "psychiatric-nursing",
    module: 0,
    slug: "understanding-psychosis",
    title: "Understanding psychosis",
    summary: "What psychosis is, its common features, and how nurses can respond safely and respectfully.",
    minutes: 12,
    isFree: false,
    sections: [
      {
        heading: "What psychosis is",
        paragraphs: ["Psychosis is a state in which a person's thoughts and perceptions are disrupted so that they have difficulty telling what is real. It is a feature of several conditions, including schizophrenia, bipolar disorder, severe depression and substance-induced states, and can also have physical causes such as infection or delirium."],
      },
      {
        heading: "Common features",
        list: [
          "Hallucinations: perceptions without an external stimulus, most often hearing voices.",
          "Delusions: fixed false beliefs not shared by the person's culture, which do not change with evidence.",
          "Disorganised thinking or speech.",
          "Negative symptoms: reduced motivation, flat affect, social withdrawal.",
        ],
      },
      {
        heading: "Nursing approach",
        list: [
          "Stay calm, use short clear sentences and give the person space.",
          "Acknowledge the experience without arguing about the belief: 'That must be frightening.'",
          "Assess risk to self and others and follow your service's procedures.",
          "Screen for physical causes and substance use; report new confusion.",
          "Support the family with information and involve them where the person agrees.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Hallucination", definition: "A sensory experience that occurs without an external stimulus." },
      { term: "Delusion", definition: "A fixed false belief held despite clear evidence to the contrary and not explained by culture or religion." },
      { term: "Insight", definition: "A person's awareness that they are unwell and need help." },
    ],
    concepts: [
      { title: "Cultural context", body: "Beliefs that are shared within a person's culture or faith are not delusions. Ask family or community members when unsure." },
      { title: "Stigma", body: "Respectful language — 'a person with schizophrenia', not 'a schizophrenic' — supports recovery." },
    ],
    theories: [],
    clinicalApplications: "When a patient says voices are telling them to leave, ask what the voices say, how distressing they are and whether they include commands to harm; record and report according to your risk procedure.",
    revisionNotes: "Psychosis = difficulty telling what is real. Hallucinations, delusions, disorganisation, negative symptoms. Calm, clear, non-argumentative; assess risk; rule out physical causes.",
    references: [textbook("Stuart's Principles and Practice of Psychiatric Nursing", "Elsevier"), textbook("mhGAP Intervention Guide", "World Health Organization")],
  }),
  build({
    subject: "nursing-research",
    module: 0,
    slug: "steps-of-the-research-process",
    title: "Steps of the research process",
    summary: "From a research question to sharing findings: the stages of a study and what each one involves.",
    minutes: 11,
    isFree: true,
    sections: [
      {
        heading: "The steps",
        ordered: true,
        list: [
          "Identify the problem and write a clear research question.",
          "Review the literature to learn what is already known.",
          "Choose a theoretical or conceptual framework.",
          "State objectives or hypotheses.",
          "Select the design, setting, population and sample.",
          "Obtain ethical approval and informed consent.",
          "Collect data with tested tools.",
          "Analyse the data.",
          "Interpret and discuss the findings.",
          "Disseminate: report, publish and present.",
        ],
      },
      {
        heading: "Writing a good question",
        paragraphs: ["A useful format for clinical questions is PICO: Population, Intervention or exposure, Comparison, and Outcome. For example: in adult surgical patients (P), does pre-operative education (I) compared with usual care (C) reduce anxiety (O)?"],
      },
    ],
    keyDefinitions: [
      { term: "Hypothesis", definition: "A testable prediction about the relationship between variables." },
      { term: "Sample", definition: "The subset of the population that takes part in a study." },
      { term: "Ethical approval", definition: "Permission from a recognised ethics committee confirming that a study protects participants." },
    ],
    concepts: [
      { title: "Validity and reliability", body: "Validity asks whether a tool measures what it claims to; reliability asks whether it gives consistent results." },
      { title: "Research versus audit", body: "Research generates new knowledge; audit checks practice against an existing standard." },
    ],
    theories: [],
    clinicalApplications: "Notice repeated problems on the ward and write them as PICO questions. They are the starting point for evidence searches, audits and student projects.",
    revisionNotes: "Question → literature → framework → objectives → design and sample → ethics → data collection → analysis → interpretation → dissemination. PICO for clinical questions.",
    references: [textbook("Polit & Beck: Nursing Research", "Wolters Kluwer")],
  }),
  build({
    subject: "nursing-leadership-and-management",
    module: 1,
    slug: "principles-of-delegation",
    title: "Principles of delegation",
    summary: "How to delegate tasks safely: the right task, person, circumstances, direction and supervision.",
    minutes: 10,
    isFree: true,
    sections: [
      {
        heading: "What delegation is",
        paragraphs: ["Delegation is giving another person the authority to carry out a task while you keep accountability for the decision to delegate. You can delegate tasks, not your professional judgement."],
      },
      {
        heading: "The five rights of delegation",
        list: [
          "Right task: routine, predictable, within the person's role.",
          "Right circumstances: the patient is stable and resources are available.",
          "Right person: has the training and competence.",
          "Right direction and communication: clear, specific instructions including what to report back.",
          "Right supervision and evaluation: you check the outcome and give feedback.",
        ],
      },
      {
        heading: "What not to delegate",
        paragraphs: ["Assessment, care planning, evaluation and anything needing nursing judgement remain with the registered nurse. Follow your regulator's scope of practice and local policy."],
      },
    ],
    keyDefinitions: [
      { term: "Accountability", definition: "Being answerable for your decisions and actions." },
      { term: "Responsibility", definition: "The duty to carry out a task to an expected standard." },
      { term: "Scope of practice", definition: "The activities a professional is educated, competent and authorised to perform." },
    ],
    concepts: [
      { title: "Closed-loop communication", body: "Ask the person to repeat back the task and agree when and what they will report." },
      { title: "Workload balance", body: "Fair delegation considers patient acuity and staff experience, not just numbers." },
    ],
    theories: [{ name: "Situational leadership", summary: "Leaders adapt their style — directing, coaching, supporting or delegating — to the competence and commitment of the team member." }],
    clinicalApplications: "Before asking a care assistant to record observations, confirm they are trained, state which values to report immediately, and review the chart yourself.",
    revisionNotes: "Delegate the task, keep the accountability. Five rights: task, circumstances, person, direction, supervision. Assessment and evaluation stay with the nurse.",
    references: [textbook("Leadership and Nursing Care Management", "Elsevier")],
  }),
  build({
    subject: "pathophysiology",
    module: 0,
    slug: "the-inflammatory-response",
    title: "The inflammatory response",
    summary: "Why inflamed tissue becomes red, hot, swollen and painful, and how inflammation leads to healing or chronic damage.",
    minutes: 13,
    isFree: true,
    sections: [
      {
        heading: "Purpose of inflammation",
        paragraphs: ["Inflammation is the body's protective response to injury or infection. It brings white blood cells and proteins to the area, removes damaged tissue and starts repair."],
      },
      {
        heading: "Vascular and cellular events",
        ordered: true,
        list: [
          "Brief vasoconstriction, then vasodilation increases blood flow (redness and heat).",
          "Capillaries become more permeable, so fluid and proteins leak into tissue (swelling).",
          "Chemical mediators such as histamine and prostaglandins stimulate nerve endings (pain).",
          "Neutrophils and then macrophages move into the tissue and engulf debris and microbes.",
        ],
      },
      {
        heading: "Outcomes",
        list: [
          "Resolution: tissue returns to normal.",
          "Repair by scar tissue: when damage is extensive.",
          "Abscess formation: a walled-off collection of pus.",
          "Chronic inflammation: persists for weeks or longer and can damage tissue.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Cardinal signs", definition: "Redness, heat, swelling, pain and loss of function." },
      { term: "Exudate", definition: "Fluid with proteins and cells that leaks from vessels into inflamed tissue." },
      { term: "Chemotaxis", definition: "Movement of white blood cells towards chemical signals at the site of injury." },
    ],
    concepts: [
      { title: "Systemic effects", body: "Fever, raised white cell count and fatigue can accompany significant inflammation." },
      { title: "Inflammation is not infection", body: "Inflammation also follows trauma, burns and surgery without infection." },
    ],
    theories: [],
    clinicalApplications: "When assessing a wound or cannula site, look for spreading redness, increasing pain, heat, swelling or discharge, and record the size of any redness to track change.",
    revisionNotes: "Vasodilation (red, hot) + permeability (swelling) + mediators (pain) + white cells. Ends in resolution, scar, abscess or chronic inflammation.",
    references: [textbook("Robbins & Cotran Pathologic Basis of Disease", "Elsevier")],
  }),
  build({
    subject: "nutrition-and-dietetics",
    module: 1,
    slug: "body-mass-index-and-anthropometry",
    title: "BMI and anthropometry",
    summary: "Measuring weight, height, BMI and mid-upper arm circumference, and what the numbers can and cannot tell you.",
    minutes: 10,
    isFree: true,
    sections: [
      {
        heading: "Measurements",
        list: [
          "Weight: on calibrated scales, light clothing, same time of day where possible.",
          "Height: standing, without shoes; length board for infants.",
          "Body mass index (BMI): weight in kilograms divided by height in metres squared.",
          "Mid-upper arm circumference (MUAC): a quick screen for undernutrition, especially in children and pregnant women.",
          "Waist circumference: an indicator of central fat and cardiometabolic risk.",
        ],
      },
      {
        heading: "Interpreting BMI in adults",
        paragraphs: ["The commonly used WHO adult categories are: under 18.5 underweight, 18.5 to 24.9 normal range, 25 to 29.9 overweight, 30 or above obesity. BMI does not distinguish muscle from fat and is not used in the same way for children, who are assessed with growth charts."],
      },
      {
        heading: "Worked example",
        paragraphs: ["An adult weighs 72 kg and is 1.70 m tall. BMI = 72 ÷ (1.70 × 1.70) = 72 ÷ 2.89 ≈ 24.9."],
      },
    ],
    keyDefinitions: [
      { term: "Anthropometry", definition: "Measurement of body size and composition." },
      { term: "MUAC", definition: "Mid-upper arm circumference, measured at the midpoint between shoulder and elbow." },
      { term: "Malnutrition", definition: "Deficiency, excess or imbalance of energy or nutrients; includes undernutrition and overweight." },
    ],
    concepts: [
      { title: "Trends matter", body: "Unplanned weight loss over weeks is often more meaningful than a single BMI value." },
      { title: "Accuracy", body: "Recording errors in height are common. Measure rather than ask when you can." },
    ],
    theories: [],
    clinicalApplications: "Weigh patients on admission and weekly (or as your ward requires), plot changes, and refer unplanned weight loss to the dietitian or doctor.",
    revisionNotes: "BMI = kg ÷ m². Adult categories: <18.5, 18.5–24.9, 25–29.9, ≥30. Children: growth charts. MUAC for quick screening.",
    references: [textbook("Body mass index guidance", "World Health Organization")],
  }),
  build({
    subject: "health-assessment",
    module: 1,
    slug: "four-examination-techniques",
    title: "The four examination techniques",
    summary: "Inspection, palpation, percussion and auscultation: what each one is for and how to do it well.",
    minutes: 11,
    isFree: true,
    sections: [
      {
        heading: "Inspection",
        paragraphs: ["Looking carefully, in good light, with the area exposed and the person's dignity protected. Compare both sides. Inspection starts the moment you meet the person: posture, breathing, colour, mood."],
      },
      {
        heading: "Palpation",
        paragraphs: ["Using the hands to feel. Light palpation checks tenderness, temperature and texture; deep palpation assesses organs and masses. Palpate tender areas last and watch the face for discomfort."],
      },
      {
        heading: "Percussion",
        paragraphs: ["Tapping to produce sounds that indicate whether underlying tissue contains air, fluid or solid tissue: resonant over healthy lung, dull over fluid or solid organ, tympanic over gas-filled bowel."],
      },
      {
        heading: "Auscultation",
        paragraphs: ["Listening with a stethoscope to heart, lung and bowel sounds. Use a quiet room, place the diaphragm on bare skin and listen to full breaths or cycles at each point."],
      },
    ],
    keyDefinitions: [
      { term: "Tympany", definition: "A drum-like percussion note over air-filled structures such as the stomach." },
      { term: "Dullness", definition: "A thud-like percussion note over dense tissue or fluid." },
      { term: "Systematic examination", definition: "Following a consistent order so nothing is missed." },
    ],
    concepts: [
      { title: "Order for the abdomen", body: "Inspect, auscultate, then percuss and palpate, because touching the abdomen can change bowel sounds." },
      { title: "Consent and chaperones", body: "Explain each step, gain consent and offer a chaperone in line with policy." },
    ],
    theories: [],
    clinicalApplications: "During a respiratory assessment: inspect rate, effort and chest movement; palpate expansion; percuss for dullness; auscultate both sides comparing top, middle and bottom.",
    revisionNotes: "Inspect, palpate, percuss, auscultate (abdomen: inspect, auscultate, percuss, palpate). Compare sides. Consent and dignity throughout.",
    references: [textbook("Bates' Guide to Physical Examination and History Taking", "Wolters Kluwer")],
  }),
  build({
    subject: "emergency-nursing",
    module: 0,
    slug: "the-abcde-approach",
    title: "The ABCDE approach",
    summary: "A systematic way to assess and treat an acutely unwell person, dealing with the most life-threatening problems first.",
    minutes: 13,
    isFree: true,
    sections: [
      {
        heading: "Principles",
        paragraphs: ["Work through each step in order, treat problems as you find them, reassess often and call for help early. If the person has no signs of life, start resuscitation according to current guidelines instead."],
      },
      {
        heading: "The steps",
        list: [
          "A — Airway: is it open? Look for obstruction, listen for noisy breathing. Use simple manoeuvres and call for help.",
          "B — Breathing: rate, effort, chest movement, oxygen saturation. Give oxygen as prescribed or per protocol.",
          "C — Circulation: pulse, blood pressure, capillary refill, skin colour and temperature, bleeding, urine output.",
          "D — Disability: level of consciousness (for example AVPU), pupils, blood glucose.",
          "E — Exposure: examine the whole body for rashes, wounds or bleeding while keeping the person warm and protecting dignity.",
        ],
      },
      {
        heading: "Handover",
        paragraphs: ["Communicate findings in a structured way such as SBAR: Situation, Background, Assessment, Recommendation."],
      },
    ],
    keyDefinitions: [
      { term: "AVPU", definition: "A quick consciousness scale: Alert, responds to Voice, responds to Pain, Unresponsive." },
      { term: "Capillary refill time", definition: "Time for colour to return after pressing on skin; prolonged refill suggests poor perfusion." },
      { term: "SBAR", definition: "A structured communication tool: Situation, Background, Assessment, Recommendation." },
    ],
    concepts: [
      { title: "Treat as you go", body: "Do not move to B if the airway is blocked. Fix each problem before moving on." },
      { title: "Reassessment", body: "Repeat ABCDE after every intervention and whenever the person changes." },
    ],
    theories: [],
    clinicalApplications: "A drowsy patient with a respiratory rate of 30 and low saturation: open and check the airway, sit them up if safe, apply oxygen per protocol, call for urgent review and continue through C, D and E.",
    revisionNotes: "Airway, Breathing, Circulation, Disability, Exposure. Treat as you go, reassess, call early, hand over with SBAR.",
    references: [textbook("The ABCDE approach", "Resuscitation Council UK"), textbook("Emergency Triage Assessment and Treatment (ETAT)", "World Health Organization")],
  }),
  build({
    subject: "critical-care-nursing",
    module: 0,
    slug: "early-warning-scores",
    title: "Early warning scores",
    summary: "How track-and-trigger tools turn routine observations into a signal that a patient is deteriorating.",
    minutes: 10,
    isFree: false,
    sections: [
      {
        heading: "What an early warning score does",
        paragraphs: ["Patients often show changes in their observations hours before a cardiac arrest or ICU admission. An early warning score gives each observation a value based on how far it is from normal; the total guides how often to observe and who to call."],
      },
      {
        heading: "Parameters usually scored",
        list: [
          "Respiratory rate — often the earliest sign of deterioration.",
          "Oxygen saturation and whether supplemental oxygen is used.",
          "Temperature.",
          "Systolic blood pressure.",
          "Pulse rate.",
          "Level of consciousness or new confusion.",
        ],
      },
      {
        heading: "Escalation",
        paragraphs: ["Each hospital sets its own thresholds and responses. Follow your local chart: higher scores mean more frequent observations and faster senior review. A single very abnormal value can trigger escalation even if the total is low. Trust your clinical concern too."],
      },
    ],
    keyDefinitions: [
      { term: "Track and trigger", definition: "A system that tracks observations over time and triggers a set response at agreed thresholds." },
      { term: "Deterioration", definition: "A change in a patient's condition that increases risk of serious harm or death." },
      { term: "Escalation", definition: "Calling the right person with the right urgency." },
    ],
    concepts: [
      { title: "Respiratory rate is often missed", body: "Count for a full minute. A rising rate is a sensitive early sign." },
      { title: "Scores support judgement", body: "A score does not replace your assessment; escalate if you are worried even with a low score." },
    ],
    theories: [],
    clinicalApplications: "When a score rises, repeat a full ABCDE assessment, escalate using SBAR as your chart directs, and document the time, who you called and the plan.",
    revisionNotes: "Score respiratory rate, SpO₂, oxygen use, temperature, systolic BP, pulse, consciousness. Higher score → more frequent observations and senior review. Follow the local chart.",
    references: [textbook("National Early Warning Score (NEWS2)", "Royal College of Physicians")],
  }),
  build({
    subject: "geriatric-nursing",
    module: 1,
    slug: "preventing-falls-in-older-adults",
    title: "Preventing falls in older adults",
    summary: "Why older people fall, how to assess risk and what nurses can do to prevent harm.",
    minutes: 10,
    isFree: true,
    sections: [
      {
        heading: "Why falls matter",
        paragraphs: ["Falls are a major cause of injury, fractures and loss of independence in older adults. Fear of falling can lead to reduced activity, which increases weakness and the risk of further falls."],
      },
      {
        heading: "Risk factors",
        list: [
          "Previous falls.",
          "Muscle weakness, poor balance or gait problems.",
          "Confusion, delirium or dementia.",
          "Medicines that cause drowsiness or low blood pressure.",
          "Poor eyesight, unsuitable footwear, clutter and poor lighting.",
          "Urgency or incontinence leading to rushed trips to the toilet.",
        ],
      },
      {
        heading: "Prevention",
        list: [
          "Assess falls risk on admission and when condition changes.",
          "Keep the call bell, glasses and walking aid within reach.",
          "Offer regular toileting.",
          "Ensure safe footwear, good lighting and a clear floor.",
          "Ask for a medicines review where drugs may contribute.",
          "Encourage safe mobility and strength exercises.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Fall", definition: "An unplanned descent to the floor or a lower level." },
      { term: "Postural hypotension", definition: "A drop in blood pressure on standing that can cause dizziness and falls." },
      { term: "Delirium", definition: "An acute, fluctuating disturbance in attention and awareness, often with a physical cause." },
    ],
    concepts: [
      { title: "Multifactorial assessment", body: "Most falls have several causes, so prevention combines several measures." },
      { title: "After a fall", body: "Check for injury before moving the person, follow the post-fall protocol, and review why it happened." },
    ],
    theories: [],
    clinicalApplications: "For a newly admitted 82-year-old who is unsteady, place them near the nurses' station if possible, check lying and standing blood pressure as per policy, and agree a toileting plan.",
    revisionNotes: "Risks: previous falls, weakness, confusion, medicines, vision, environment, continence. Prevent with assessment, environment, footwear, toileting, medicines review, exercise.",
    references: [textbook("Step safely: strategies for preventing and managing falls across the life-course", "World Health Organization")],
  }),
  build({
    subject: "reproductive-health",
    module: 0,
    slug: "family-planning-counselling",
    title: "Family planning counselling",
    summary: "A client-centred approach to helping people choose a contraceptive method that suits them.",
    minutes: 11,
    isFree: true,
    sections: [
      {
        heading: "Principles",
        list: [
          "Voluntary choice: the client decides, free from pressure.",
          "Privacy and confidentiality.",
          "Accurate, balanced information about effectiveness, side effects and return to fertility.",
          "Respect for the client's values and situation.",
        ],
      },
      {
        heading: "Method groups",
        list: [
          "Long-acting reversible: implants and intrauterine devices.",
          "Short-acting hormonal: pills and injectables.",
          "Barrier: male and female condoms (also protect against STIs).",
          "Permanent: tubal ligation and vasectomy.",
          "Fertility awareness and lactational amenorrhoea, which need specific conditions to be effective.",
        ],
      },
      {
        heading: "Checking eligibility",
        paragraphs: ["Use the current WHO Medical Eligibility Criteria and your national guideline to check whether a method is suitable for a client's health conditions. Refer when you are unsure."],
      },
    ],
    keyDefinitions: [
      { term: "Contraceptive effectiveness", definition: "How well a method prevents pregnancy with typical and with perfect use." },
      { term: "Dual protection", definition: "Protection against both pregnancy and sexually transmitted infections, for example condoms with another method." },
      { term: "Informed choice", definition: "A decision made freely with full, accurate information." },
    ],
    concepts: [
      { title: "Typical versus perfect use", body: "Methods that depend on daily action have a bigger gap between perfect and typical use than long-acting methods." },
      { title: "Follow-up", body: "Tell clients they can return at any time to change methods or for side effects." },
    ],
    theories: [],
    clinicalApplications: "Start by asking about the client's plans for children and what matters most to them (for example privacy or few clinic visits), then discuss methods that fit those needs.",
    revisionNotes: "Voluntary, private, accurate, respectful. LARCs, short-acting hormonal, barrier, permanent, natural methods. Check eligibility with WHO MEC and national guidance.",
    references: [textbook("Family Planning: A Global Handbook for Providers", "World Health Organization and Johns Hopkins")],
  }),
  build({
    subject: "public-health",
    module: 0,
    slug: "levels-of-prevention",
    title: "Levels of prevention",
    summary: "Primary, secondary and tertiary prevention, with examples from nursing practice.",
    minutes: 9,
    isFree: true,
    sections: [
      {
        heading: "Primary prevention",
        paragraphs: ["Stops disease before it starts. Examples: immunisation, safe water, insecticide-treated nets, health education on healthy diet and physical activity."],
      },
      {
        heading: "Secondary prevention",
        paragraphs: ["Finds disease early, before symptoms or complications. Examples: blood pressure screening, cervical cancer screening, HIV testing, growth monitoring."],
      },
      {
        heading: "Tertiary prevention",
        paragraphs: ["Reduces the impact of established disease. Examples: rehabilitation after stroke, diabetic foot care, support groups for people living with chronic illness."],
      },
    ],
    keyDefinitions: [
      { term: "Prevention", definition: "Actions that reduce the occurrence or impact of disease." },
      { term: "Screening", definition: "Testing people without symptoms to find disease early." },
      { term: "Rehabilitation", definition: "Care that helps a person regain function and independence." },
    ],
    concepts: [
      { title: "Upstream thinking", body: "Primary prevention often addresses causes outside health care, such as housing, sanitation and education." },
      { title: "One condition, three levels", body: "For hypertension: salt reduction (primary), screening (secondary), adherence support to prevent stroke (tertiary)." },
    ],
    theories: [],
    clinicalApplications: "When planning a community session, decide which level you are targeting and choose activities and measures to match.",
    revisionNotes: "Primary: prevent onset. Secondary: detect early. Tertiary: limit damage and rehabilitate.",
    references: [textbook("Park's Textbook of Preventive and Social Medicine", "Banarsidas Bhanot")],
  }),
  build({
    subject: "epidemiology",
    module: 0,
    slug: "incidence-and-prevalence",
    title: "Incidence and prevalence",
    summary: "Two core measures of disease frequency, how to calculate them and when to use each.",
    minutes: 12,
    isFree: true,
    sections: [
      {
        heading: "Incidence",
        paragraphs: [
          "Incidence counts new cases in a population at risk over a defined period. It describes the risk of developing a condition.",
          "Incidence proportion = number of new cases during the period ÷ population at risk at the start of the period.",
        ],
      },
      {
        heading: "Prevalence",
        paragraphs: [
          "Prevalence counts all existing cases (new and old) at a point or over a period. It describes how common a condition is and the burden on services.",
          "Point prevalence = number of existing cases at a point in time ÷ total population at that time.",
        ],
      },
      {
        heading: "Worked example",
        paragraphs: ["A village has 2,000 people. On 1 January, 40 have hypertension. During the year, 20 more are newly diagnosed among the 1,960 without it. Point prevalence on 1 January = 40 ÷ 2,000 = 2%. Incidence over the year ≈ 20 ÷ 1,960 ≈ 1.0%."],
      },
      {
        heading: "How they relate",
        paragraphs: ["For a stable condition, prevalence is roughly incidence multiplied by average duration. A long-lasting condition can have high prevalence even with low incidence."],
      },
    ],
    keyDefinitions: [
      { term: "Population at risk", definition: "People who could develop the condition during the period." },
      { term: "Rate", definition: "A measure of how often an event happens in a population over time." },
      { term: "Numerator and denominator", definition: "The count of cases (numerator) over the population counted (denominator)." },
    ],
    concepts: [
      { title: "Use incidence for causes", body: "Studies of risk factors and new interventions use incidence." },
      { title: "Use prevalence for planning", body: "Service planning, such as how many clinic places are needed, uses prevalence." },
    ],
    theories: [],
    clinicalApplications: "When reading a district report, check whether figures are incidence or prevalence before comparing with another district or year.",
    revisionNotes: "Incidence = new cases ÷ population at risk over time. Prevalence = all cases ÷ population at a time. Prevalence ≈ incidence × duration.",
    references: [textbook("Gordis Epidemiology", "Elsevier")],
  }),
  build({
    subject: "primary-health-care",
    module: 0,
    slug: "principles-of-primary-health-care",
    title: "Principles of primary health care",
    summary: "The ideas behind primary health care from Alma-Ata to Astana, and what they mean for nurses.",
    minutes: 10,
    isFree: true,
    sections: [
      {
        heading: "Background",
        paragraphs: ["The Declaration of Alma-Ata (1978) set out primary health care as the key to health for all. The Declaration of Astana (2018) renewed this commitment and linked it to universal health coverage and the Sustainable Development Goals."],
      },
      {
        heading: "Core principles",
        list: [
          "Equity: services reach those most in need.",
          "Community participation: people take part in planning and running services.",
          "Intersectoral collaboration: health works with education, water, agriculture and other sectors.",
          "Appropriate technology: methods that are effective, affordable and acceptable.",
          "Health promotion and prevention alongside treatment.",
        ],
      },
      {
        heading: "Ghana context",
        paragraphs: ["Community-based health planning and services bring basic care close to where people live. Check current Ghana Health Service policy documents for the latest structure and roles; this lesson does not describe official policy."],
      },
    ],
    keyDefinitions: [
      { term: "Primary health care", definition: "Essential care based on practical, acceptable methods made universally accessible through community participation at an affordable cost." },
      { term: "Universal health coverage", definition: "Everyone can use the quality health services they need without financial hardship." },
      { term: "Intersectoral collaboration", definition: "Working with sectors outside health to improve health outcomes." },
    ],
    concepts: [
      { title: "First point of contact", body: "Primary care is where most people first meet the health system, so access and trust there shape everything after." },
      { title: "Continuity", body: "Knowing a community over time improves prevention and early detection." },
    ],
    theories: [],
    clinicalApplications: "When planning a community outreach, involve community leaders early, use local data to choose priorities and link with schools and water committees.",
    revisionNotes: "Alma-Ata 1978, Astana 2018. Equity, participation, intersectoral work, appropriate technology, promotion and prevention.",
    references: [textbook("Declaration of Astana", "World Health Organization and UNICEF")],
  }),
  build({
    subject: "palliative-care",
    module: 1,
    slug: "assessing-pain-in-palliative-care",
    title: "Assessing pain in palliative care",
    summary: "A holistic approach to understanding and recording pain in people with life-limiting illness.",
    minutes: 11,
    isFree: false,
    sections: [
      {
        heading: "Total pain",
        paragraphs: ["Cicely Saunders described 'total pain': physical, psychological, social and spiritual distress all contribute to suffering. Good assessment explores each part."],
      },
      {
        heading: "Assessment questions",
        list: [
          "Site: where is the pain? Is there more than one?",
          "Character: aching, burning, stabbing, cramping?",
          "Severity: use a numerical or faces scale the person understands.",
          "Timing: constant or coming and going? What makes it better or worse?",
          "Impact: on sleep, mood, eating and daily activities.",
          "Meaning: what does the pain mean to the person and their family?",
        ],
      },
      {
        heading: "People who cannot report pain",
        paragraphs: ["For people with advanced dementia or reduced consciousness, use an observational tool and watch for grimacing, groaning, guarding, restlessness or changes in behaviour. Involve family who know the person well."],
      },
    ],
    keyDefinitions: [
      { term: "Palliative care", definition: "Care that improves quality of life for people with life-limiting illness and their families by preventing and relieving suffering." },
      { term: "Breakthrough pain", definition: "A flare of pain that occurs despite otherwise controlled background pain." },
      { term: "Total pain", definition: "The combined physical, psychological, social and spiritual dimensions of pain." },
    ],
    concepts: [
      { title: "Regular reassessment", body: "Reassess after every change in treatment and at regular intervals, and record the score and its effect on function." },
      { title: "Believe the person", body: "Pain is what the person says it is. Your job is to assess and act, not to doubt." },
    ],
    theories: [],
    clinicalApplications: "Record pain scores with routine observations, report uncontrolled or new pain promptly, and give prescribed analgesia on time and as prescribed.",
    revisionNotes: "Total pain: physical, psychological, social, spiritual. Ask site, character, severity, timing, impact, meaning. Observational tools for those who cannot say.",
    references: [textbook("Oxford Textbook of Palliative Medicine", "Oxford University Press")],
  }),
  build({
    subject: "health-promotion",
    module: 0,
    slug: "the-ottawa-charter",
    title: "The Ottawa Charter",
    summary: "The five action areas of the Ottawa Charter for Health Promotion and how to use them to plan an intervention.",
    minutes: 9,
    isFree: true,
    sections: [
      {
        heading: "What it is",
        paragraphs: ["The Ottawa Charter for Health Promotion (1986) defines health promotion as the process of enabling people to increase control over, and to improve, their health."],
      },
      {
        heading: "Five action areas",
        list: [
          "Build healthy public policy: laws and policies such as tobacco control.",
          "Create supportive environments: safe water, safe roads, healthy workplaces.",
          "Strengthen community action: communities set priorities and act together.",
          "Develop personal skills: education and life skills.",
          "Reorient health services: from treating illness towards promoting health.",
        ],
      },
      {
        heading: "Three strategies",
        paragraphs: ["Advocate for health, enable people to reach their potential, and mediate between different interests in society."],
      },
    ],
    keyDefinitions: [
      { term: "Health promotion", definition: "Enabling people to increase control over and improve their health." },
      { term: "Health education", definition: "Learning experiences that help people make informed health choices." },
      { term: "Advocacy", definition: "Acting to gain support for a health goal or policy." },
    ],
    concepts: [
      { title: "Beyond leaflets", body: "Education alone rarely changes behaviour; combine it with policy and environmental change." },
      { title: "Empowerment", body: "People are partners, not passive recipients." },
    ],
    theories: [{ name: "Health Belief Model", summary: "People act on health when they believe they are susceptible, the condition is serious, the action is beneficial and the barriers are manageable. A cue to action (such as a symptom, a reminder or a campaign) prompts them to act, and self-efficacy (confidence that they can do it) makes action more likely." }],
    clinicalApplications: "To reduce malaria in a community, map actions to each area: advocate for net distribution (policy), clear stagnant water (environment), work with youth groups (community), teach correct net use (skills), and offer testing at outreach (services).",
    revisionNotes: "Policy, environments, community action, personal skills, reorient services. Advocate, enable, mediate.",
    references: [textbook("Ottawa Charter for Health Promotion", "World Health Organization")],
  }),
  build({
    subject: "medical-microbiology",
    module: 0,
    slug: "collecting-specimens-for-culture",
    title: "Collecting specimens for culture",
    summary: "How correct collection, labelling and transport give reliable microbiology results.",
    minutes: 10,
    isFree: true,
    sections: [
      {
        heading: "Why technique matters",
        paragraphs: ["A poorly collected specimen can grow contaminants or miss the real pathogen, leading to wrong or delayed treatment. Most errors happen before the sample reaches the laboratory."],
      },
      {
        heading: "General rules",
        list: [
          "Collect before antimicrobials are started where possible, without delaying urgent treatment.",
          "Use the correct sterile container for the specimen type.",
          "Use aseptic technique and avoid touching the inside of the container.",
          "Label at the bedside with patient details, date, time and specimen site.",
          "Complete the request form with clinical details and current antimicrobials.",
          "Send promptly or store as the laboratory directs.",
        ],
      },
      {
        heading: "Common specimens",
        list: [
          "Midstream urine: clean the area, discard the first part of the stream, collect the middle part.",
          "Wound swab: clean off loose debris first, then swab the wound bed.",
          "Sputum: deep cough in the morning, not saliva.",
          "Blood cultures: follow your hospital's skin preparation and bottle order procedure.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Culture", definition: "Growing micro-organisms from a specimen in the laboratory to identify them." },
      { term: "Sensitivity testing", definition: "Testing which antimicrobials inhibit the organism grown." },
      { term: "Contaminant", definition: "An organism introduced during collection that is not causing the infection." },
    ],
    concepts: [
      { title: "Chain of custody", body: "Correct labelling ensures the result belongs to the right patient." },
      { title: "Antimicrobial stewardship", body: "Good specimens allow narrower, targeted treatment and slow resistance." },
    ],
    theories: [],
    clinicalApplications: "Before sending a wound swab, write the site and appearance on the form, for example 'left heel ulcer, green discharge', to help the laboratory interpret the growth.",
    revisionNotes: "Before antimicrobials where possible, sterile container, aseptic technique, label at bedside, complete form, send promptly.",
    references: [textbook("Bailey & Scott's Diagnostic Microbiology", "Elsevier")],
  }),
  build({
    subject: "clinical-nursing-skills",
    module: 0,
    slug: "hand-hygiene-technique",
    title: "Hand hygiene technique",
    summary: "When and how to clean hands, using the WHO five moments and correct technique.",
    minutes: 8,
    isFree: true,
    sections: [
      {
        heading: "The five moments",
        ordered: true,
        list: [
          "Before touching a patient.",
          "Before a clean or aseptic procedure.",
          "After body fluid exposure risk.",
          "After touching a patient.",
          "After touching patient surroundings.",
        ],
      },
      {
        heading: "Alcohol hand rub or soap and water",
        paragraphs: ["Alcohol-based hand rub is preferred for routine hand hygiene when hands are not visibly soiled. Wash with soap and water when hands are visibly dirty and, depending on local guidance, after caring for patients with diarrhoeal illness such as suspected Clostridioides difficile infection."],
      },
      {
        heading: "Technique",
        list: [
          "Remove jewellery and keep nails short.",
          "Cover all surfaces: palms, backs, between fingers, backs of fingers, thumbs, fingertips and wrists.",
          "Hand rub: rub until dry, about 20 to 30 seconds.",
          "Soap and water: wet, apply soap, rub all surfaces, rinse, dry thoroughly with a single-use towel; the whole wash takes about 40 to 60 seconds.",
        ],
      },
    ],
    keyDefinitions: [
      { term: "Hand hygiene", definition: "Any action of cleaning hands to remove or kill micro-organisms." },
      { term: "Aseptic procedure", definition: "A procedure that must be done without introducing micro-organisms, such as inserting a catheter." },
      { term: "Patient zone", definition: "The patient and their immediate surroundings." },
    ],
    concepts: [
      { title: "Gloves are not a substitute", body: "Clean hands before putting on gloves and after removing them." },
      { title: "Commonly missed areas", body: "Thumbs, fingertips and between fingers are most often missed." },
    ],
    theories: [],
    clinicalApplications: "Practise the steps with a hand rub and an ultraviolet training lotion if your skills lab has one, to see which areas you miss.",
    revisionNotes: "Five moments: before patient, before aseptic, after fluid, after patient, after surroundings. Rub preferred unless visibly soiled. All surfaces.",
    references: [textbook("WHO Guidelines on Hand Hygiene in Health Care", "World Health Organization")],
    activities: [
      { kind: "practice", title: "Observe and self-check", body: "During one shift, count your own hand hygiene opportunities and how many you completed. Note which moment you missed most often." },
    ],
  }),
  build({
    subject: "biostatistics",
    module: 0,
    slug: "mean-median-and-mode",
    title: "Mean, median and mode",
    summary: "Three measures of the centre of a data set, how to calculate them, and which to choose.",
    minutes: 10,
    isFree: true,
    sections: [
      {
        heading: "Definitions",
        list: [
          "Mean: add all values and divide by the number of values.",
          "Median: the middle value when values are ordered (the average of the two middle values for an even count).",
          "Mode: the most frequent value.",
        ],
      },
      {
        heading: "Worked example",
        paragraphs: [
          "Length of stay in days for seven patients: 2, 3, 3, 4, 5, 6, 20.",
          "Mean = (2 + 3 + 3 + 4 + 5 + 6 + 20) ÷ 7 = 43 ÷ 7 ≈ 6.1 days. Median = 4 days (the fourth value). Mode = 3 days.",
        ],
      },
      {
        heading: "Which to use",
        paragraphs: ["The mean is pulled by extreme values: one 20-day stay raised it above most patients' stays. For skewed data, such as length of stay or income, the median better describes a typical value. The mode is useful for categories, such as the most common blood group."],
      },
    ],
    keyDefinitions: [
      { term: "Measure of central tendency", definition: "A single value that describes the centre of a data set." },
      { term: "Outlier", definition: "A value far from the others in a data set." },
      { term: "Skewed distribution", definition: "Data with a longer tail on one side, so the mean and median differ." },
    ],
    concepts: [
      { title: "Report spread too", body: "A centre alone hides variation. Report range or interquartile range with the median, and standard deviation with the mean." },
      { title: "Level of measurement", body: "Mode suits nominal data, median suits ordinal or skewed data, mean suits interval or ratio data that are roughly symmetrical." },
    ],
    theories: [],
    clinicalApplications: "When presenting a ward audit of waiting times, report the median with the range if a few patients waited much longer than the rest.",
    revisionNotes: "Mean = sum ÷ n (sensitive to outliers). Median = middle value (good for skewed data). Mode = most frequent (good for categories).",
    references: [textbook("Medical Statistics at a Glance", "Wiley-Blackwell")],
  }),
];
