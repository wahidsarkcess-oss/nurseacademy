/**
 * SAMPLE lessons, written for NurseAcademy as study material.
 * Not official NMC content. Check every lesson against your course notes,
 * current textbooks and local protocols before relying on it.
 */

export type SampleLesson = {
  subject: string; // subject slug
  module: number; // index into the subject's modules
  slug: string;
  title: string;
  summary: string;
  minutes: number;
  isFree: boolean;
  html: string;
  keyDefinitions: { term: string; definition: string }[];
  concepts: { title: string; body: string }[];
  theories: { name: string; summary: string }[];
  clinicalApplications: string;
  revisionNotes: string;
  references: { title: string; publisher: string; url?: string }[];
  activities: { kind: "reading" | "reflection" | "case_study" | "quiz" | "practice"; title: string; body: string }[];
};

export const sampleLessons: SampleLesson[] = [
  {
    subject: "anatomy-and-physiology",
    module: 0,
    slug: "levels-of-structural-organisation",
    title: "Levels of structural organisation",
    summary: "From chemicals to the whole organism: how the body is built in layers.",
    minutes: 12,
    isFree: true,
    html: `
<h2 id="introduction">Introduction</h2>
<p>The human body is organised in levels, each built from the one below it. Knowing these levels helps you understand how a problem at one level, such as a change in blood chemistry, can show up as a sign at another level, such as confusion or a fast heart rate.</p>
<h2 id="the-six-levels">The six levels</h2>
<ol>
<li><strong>Chemical level:</strong> atoms (such as carbon, hydrogen, oxygen and nitrogen) combine into molecules such as water, glucose, proteins and DNA.</li>
<li><strong>Cellular level:</strong> molecules form cells, the basic structural and functional units of life. Examples are muscle cells, nerve cells and red blood cells.</li>
<li><strong>Tissue level:</strong> groups of similar cells that work together. There are four basic tissue types: epithelial, connective, muscle and nervous tissue.</li>
<li><strong>Organ level:</strong> two or more tissue types joined to perform a specific function, for example the stomach or the heart.</li>
<li><strong>System level:</strong> related organs with a common function, for example the digestive system.</li>
<li><strong>Organismal level:</strong> all the systems working together as one living person.</li>
</ol>
<h2 id="the-four-tissue-types">The four tissue types</h2>
<ul>
<li><strong>Epithelial tissue</strong> covers surfaces and lines cavities and glands. It protects, absorbs and secretes.</li>
<li><strong>Connective tissue</strong> supports and binds other tissues. Bone, cartilage, blood and adipose tissue are all connective tissues.</li>
<li><strong>Muscle tissue</strong> contracts to produce movement. It is skeletal, cardiac or smooth.</li>
<li><strong>Nervous tissue</strong> detects changes and carries electrical signals.</li>
</ul>
<h2 id="why-it-matters">Why it matters to nurses</h2>
<p>When you assess a patient you observe the organismal level (how they look, behave and respond). Many of the causes you are looking for sit at lower levels. Dehydration, for example, changes the concentration of molecules in body fluids, which affects cells, which affects organs such as the kidneys and brain.</p>`,
    keyDefinitions: [
      { term: "Cell", definition: "The basic structural and functional unit of a living organism." },
      { term: "Tissue", definition: "A group of similar cells, and the material between them, that perform a common function." },
      { term: "Organ", definition: "A structure made of two or more tissue types that performs a specific function." },
      { term: "System", definition: "A group of related organs with a common function." },
    ],
    concepts: [
      { title: "Structure fits function", body: "The shape and make-up of a part of the body reflects what it does, for example thin alveolar walls allow fast gas exchange." },
      { title: "Levels depend on each other", body: "A change at one level can affect every level above it." },
    ],
    theories: [],
    clinicalApplications:
      "When a patient is dehydrated, think through the levels: fluid loss changes the concentration of molecules, cells shrink, the kidneys conserve water and the brain may become confused. Your observations (urine output, mental state, skin turgor) are signs of changes at lower levels.",
    revisionNotes:
      "Six levels: chemical, cellular, tissue, organ, system, organism. Four tissue types: epithelial, connective, muscle, nervous. Structure fits function.",
    references: [{ title: "Principles of Anatomy and Physiology (Tortora & Derrickson)", publisher: "Wiley" }],
    activities: [
      { kind: "reflection", title: "Link the levels", body: "Pick one organ, such as the stomach, and name the four tissue types found in it and what each one does." },
    ],
  },
  {
    subject: "anatomy-and-physiology",
    module: 0,
    slug: "homeostasis-and-feedback",
    title: "Homeostasis and feedback systems",
    summary: "How the body keeps its internal environment stable, and what happens when it cannot.",
    minutes: 15,
    isFree: false,
    html: `
<h2 id="what-is-homeostasis">What is homeostasis?</h2>
<p>Homeostasis is the maintenance of a relatively stable internal environment despite changes inside and outside the body. Body temperature, blood glucose, blood pressure and the concentration of electrolytes are all kept within narrow limits.</p>
<h2 id="feedback-systems">Parts of a feedback system</h2>
<ul>
<li><strong>Receptor:</strong> detects a change (a stimulus) in a controlled condition.</li>
<li><strong>Control centre:</strong> usually the brain, compares the value with a set point and sends output.</li>
<li><strong>Effector:</strong> a muscle or gland that responds to bring about a change.</li>
</ul>
<h2 id="negative-feedback">Negative feedback</h2>
<p>Most body systems use negative feedback: the response reverses the original change. When blood pressure rises, baroreceptors in the carotid sinus and aortic arch signal the brain, which slows the heart and dilates blood vessels, so blood pressure falls back towards normal.</p>
<h2 id="positive-feedback">Positive feedback</h2>
<p>In positive feedback the response strengthens the original change. It is less common and usually ends when an event is complete. During labour, stretching of the cervix causes the release of oxytocin, which strengthens contractions, which stretches the cervix further, until the baby is born.</p>
<h2 id="imbalance">When homeostasis fails</h2>
<p>If a feedback system cannot correct a change, a homeostatic imbalance develops. Mild imbalance may cause symptoms; severe or long-lasting imbalance causes disease and can be fatal. Many nursing observations, such as temperature, blood glucose and blood pressure, are ways of checking that homeostasis is holding.</p>`,
    keyDefinitions: [
      { term: "Homeostasis", definition: "The maintenance of a relatively stable internal environment." },
      { term: "Negative feedback", definition: "A response that reverses the change in a controlled condition." },
      { term: "Positive feedback", definition: "A response that strengthens the change in a controlled condition." },
      { term: "Set point", definition: "The value a control centre works to maintain." },
    ],
    concepts: [
      { title: "Three parts of a feedback loop", body: "Receptor, control centre and effector." },
      { title: "Most loops are negative", body: "Positive feedback is the exception, seen in labour and blood clotting." },
    ],
    theories: [],
    clinicalApplications:
      "A fever is a raised set point. When the set point falls again (for example after an antipyretic), the body loses heat by sweating and vasodilation, which is why patients may sweat as a fever breaks. Monitor fluid balance during this time.",
    revisionNotes:
      "Homeostasis keeps conditions stable. Feedback loop: receptor, control centre, effector. Negative feedback reverses change (blood pressure, temperature, glucose). Positive feedback amplifies change (labour, clotting).",
    references: [{ title: "Principles of Anatomy and Physiology (Tortora & Derrickson)", publisher: "Wiley" }],
    activities: [
      { kind: "case_study", title: "Blood glucose after a meal", body: "Describe the receptor, control centre and effector that bring blood glucose back to normal after a meal." },
    ],
  },
  {
    subject: "anatomy-and-physiology",
    module: 1,
    slug: "cardiac-cycle-and-blood-pressure",
    title: "The cardiac cycle and blood pressure",
    summary: "What happens in one heartbeat, and the factors that set blood pressure.",
    minutes: 18,
    isFree: false,
    html: `
<h2 id="the-cardiac-cycle">The cardiac cycle</h2>
<p>The cardiac cycle is everything that happens in the heart during one heartbeat. At a resting rate of about 75 beats per minute, one cycle lasts about 0.8 seconds.</p>
<ul>
<li><strong>Systole</strong> is contraction. The atria contract first, then the ventricles, pushing blood into the pulmonary trunk and aorta.</li>
<li><strong>Diastole</strong> is relaxation, when the chambers fill with blood.</li>
</ul>
<p>The heart sounds come from valves closing. The first sound ("lub") is the atrioventricular valves closing at the start of ventricular systole. The second sound ("dub") is the semilunar valves closing at the start of ventricular diastole.</p>
<h2 id="cardiac-output">Cardiac output</h2>
<p>Cardiac output is the volume of blood each ventricle pumps per minute: <strong>cardiac output = stroke volume x heart rate</strong>. With a stroke volume of 70 mL and a heart rate of 75 beats per minute, cardiac output is about 5.25 litres per minute.</p>
<h2 id="blood-pressure">Blood pressure</h2>
<p>Blood pressure is the pressure blood exerts on the walls of blood vessels. Systolic pressure is the highest pressure during ventricular contraction; diastolic pressure is the lowest pressure during relaxation. Mean arterial pressure is roughly diastolic pressure plus one third of the pulse pressure.</p>
<p>Blood pressure depends on cardiac output and on peripheral resistance. Resistance rises when vessels narrow, when blood is more viscous and when vessels are longer. The body adjusts blood pressure through the baroreceptor reflex, hormones such as the renin-angiotensin-aldosterone system, and the kidneys' control of blood volume.</p>`,
    keyDefinitions: [
      { term: "Systole", definition: "The contraction phase of the cardiac cycle." },
      { term: "Diastole", definition: "The relaxation and filling phase of the cardiac cycle." },
      { term: "Stroke volume", definition: "The volume of blood ejected by a ventricle in one contraction." },
      { term: "Cardiac output", definition: "Stroke volume multiplied by heart rate." },
    ],
    concepts: [
      { title: "Pressure = flow x resistance", body: "Blood pressure rises if cardiac output or peripheral resistance rises." },
    ],
    theories: [],
    clinicalApplications:
      "A patient who is bleeding loses blood volume, so stroke volume falls. The heart rate rises to protect cardiac output, which is why a rising pulse can be an early sign of shock before blood pressure drops.",
    revisionNotes:
      "Cycle about 0.8 s at 75 bpm. Lub = AV valves close; dub = semilunar valves close. CO = SV x HR. BP depends on CO and peripheral resistance.",
    references: [{ title: "Principles of Anatomy and Physiology (Tortora & Derrickson)", publisher: "Wiley" }],
    activities: [
      { kind: "practice", title: "Calculate cardiac output", body: "Stroke volume 60 mL, heart rate 90 per minute. What is the cardiac output in litres per minute? (Answer: 5.4 L/min.)" },
    ],
  },
  {
    subject: "fundamentals-of-nursing",
    module: 1,
    slug: "the-nursing-process-overview",
    title: "The nursing process: an overview",
    summary: "Five steps that give structure to all nursing care: assess, diagnose, plan, implement, evaluate.",
    minutes: 15,
    isFree: true,
    html: `
<h2 id="what-it-is">What the nursing process is</h2>
<p>The nursing process is a systematic, problem-solving approach to planning and giving individualised care. It is cyclical: evaluation leads back to reassessment.</p>
<h2 id="five-steps">The five steps</h2>
<ol>
<li><strong>Assessment:</strong> collect subjective data (what the patient tells you) and objective data (what you observe and measure), then verify and organise it.</li>
<li><strong>Nursing diagnosis:</strong> analyse the data to identify the patient's actual and potential health problems that nurses can address, for example "risk for falls" or "acute pain".</li>
<li><strong>Planning:</strong> set priorities and write goals that are specific, measurable, achievable, realistic (some textbooks say relevant) and time-bound, then choose nursing interventions.</li>
<li><strong>Implementation:</strong> carry out the planned interventions and document them.</li>
<li><strong>Evaluation:</strong> judge whether the goals were met, then continue, change or end the plan.</li>
</ol>
<h2 id="setting-priorities">Setting priorities</h2>
<p>Airway, breathing and circulation problems come first. Maslow's hierarchy of needs is also used: physiological needs before safety, then love and belonging, esteem and self-actualisation.</p>
<h2 id="example">A short example</h2>
<p>A patient two days after abdominal surgery reports pain of 7 out of 10 when moving. Assessment: pain score, vital signs, wound site. Diagnosis: acute pain related to the surgical incision. Goal: pain score of 3 or less within one hour of analgesia. Interventions: give prescribed analgesia, teach splinting of the wound when coughing, reposition. Evaluation: reassess the pain score at the agreed time.</p>`,
    keyDefinitions: [
      { term: "Subjective data", definition: "Information the patient reports, such as pain or nausea." },
      { term: "Objective data", definition: "Information the nurse observes or measures, such as temperature or a wound appearance." },
      { term: "Nursing diagnosis", definition: "A clinical judgement about a person's response to actual or potential health problems." },
    ],
    concepts: [
      { title: "The process is a cycle", body: "Evaluation feeds back into assessment, so care is always being adjusted." },
      { title: "Goals are patient-centred", body: "Write goals about what the patient will achieve, not what the nurse will do." },
    ],
    theories: [
      { name: "Maslow's hierarchy of needs", summary: "Physiological, safety, love and belonging, esteem and self-actualisation needs, often used to set priorities." },
    ],
    clinicalApplications:
      "Use the five steps on every shift, even when not writing a formal care plan: assess on arrival, identify problems, decide what to do first, act, and check whether it worked.",
    revisionNotes:
      "ADPIE: Assessment, Diagnosis, Planning, Implementation, Evaluation. SMART goals. Prioritise ABC, then Maslow.",
    references: [{ title: "Fundamentals of Nursing (Potter, Perry, Stockert & Hall)", publisher: "Elsevier" }],
    activities: [
      { kind: "case_study", title: "Write a goal", body: "A patient has not opened their bowels for four days. Write one SMART goal for this problem." },
    ],
  },
  {
    subject: "fundamentals-of-nursing",
    module: 2,
    slug: "hand-hygiene-and-standard-precautions",
    title: "Hand hygiene and standard precautions",
    summary: "The simplest and most important ways to stop infections spreading in health care.",
    minutes: 14,
    isFree: true,
    html: `
<h2 id="why">Why hand hygiene matters</h2>
<p>Health care workers' hands are a major route by which micro-organisms spread between patients. Hand hygiene at the right moments is one of the most effective ways to prevent health care-associated infections.</p>
<h2 id="five-moments">The WHO "My 5 Moments for Hand Hygiene"</h2>
<ol>
<li>Before touching a patient.</li>
<li>Before a clean or aseptic procedure.</li>
<li>After body fluid exposure risk.</li>
<li>After touching a patient.</li>
<li>After touching a patient's surroundings.</li>
</ol>
<h2 id="methods">Hand rub or hand wash?</h2>
<p>Use an alcohol-based hand rub when hands are not visibly soiled; WHO describes a rub of about 20 to 30 seconds. Wash with soap and water when hands are visibly dirty or contaminated with body fluids, and in situations your institution specifies, for example when caring for patients with some diarrhoeal infections; WHO describes a wash of about 40 to 60 seconds.</p>
<h2 id="standard-precautions">Standard precautions</h2>
<p>Standard precautions apply to every patient, whatever their diagnosis:</p>
<ul>
<li>Hand hygiene.</li>
<li>Personal protective equipment (gloves, apron or gown, eye protection, mask) chosen according to the risk of exposure.</li>
<li>Respiratory hygiene and cough etiquette.</li>
<li>Safe handling and disposal of sharps.</li>
<li>Cleaning of the environment and equipment.</li>
<li>Safe handling of linen and waste.</li>
</ul>
<p>Gloves do not replace hand hygiene: clean your hands before putting gloves on and after taking them off.</p>`,
    keyDefinitions: [
      { term: "Health care-associated infection", definition: "An infection a patient acquires while receiving health care that was not present on admission." },
      { term: "Standard precautions", definition: "Basic infection prevention measures applied to every patient in every setting." },
    ],
    concepts: [
      { title: "Every patient, every time", body: "Standard precautions do not depend on a known diagnosis." },
    ],
    theories: [],
    clinicalApplications:
      "Before you give an injection you clean your hands (moment 2). After you remove gloves following a wound dressing, you clean your hands again (moment 3). Always follow your institution's infection prevention policy.",
    revisionNotes:
      "Five moments: before patient, before aseptic task, after body fluid risk, after patient, after surroundings. Rub when not visibly soiled; wash when soiled. Gloves are not a substitute for hand hygiene.",
    references: [
      { title: "WHO Guidelines on Hand Hygiene in Health Care", publisher: "World Health Organization", url: "https://www.who.int/" },
    ],
    activities: [
      { kind: "practice", title: "Spot the moment", body: "You have just helped a patient back into bed and are about to check the next patient's blood pressure. Which moments apply? (After touching a patient, and before touching a patient.)" },
    ],
  },
  {
    subject: "pharmacology",
    module: 1,
    slug: "rights-of-medication-administration",
    title: "The rights of medication administration",
    summary: "Checks that protect patients every time a medicine is given.",
    minutes: 12,
    isFree: true,
    html: `
<h2 id="the-rights">The rights</h2>
<p>Before giving any medicine, nurses check a set of "rights". Textbooks list five, six or more. A commonly used set is:</p>
<ol>
<li><strong>Right patient:</strong> confirm identity with at least two identifiers, such as name and date of birth or hospital number.</li>
<li><strong>Right drug:</strong> check the medicine against the prescription, including the expiry date.</li>
<li><strong>Right dose:</strong> check the prescribed dose and calculate it carefully. Double-check high-risk medicines and all paediatric doses.</li>
<li><strong>Right route:</strong> oral, intravenous, intramuscular, subcutaneous and so on.</li>
<li><strong>Right time:</strong> give at the prescribed time and frequency.</li>
<li><strong>Right documentation:</strong> record what was given, after giving it.</li>
<li><strong>Right reason:</strong> know why the patient is receiving the medicine.</li>
<li><strong>Right response:</strong> monitor that the medicine has the intended effect and watch for adverse effects.</li>
<li><strong>Right to refuse:</strong> a patient with capacity may refuse a medicine; document and report this.</li>
</ol>
<h2 id="allergies">Allergies</h2>
<p>Always ask about allergies and check the chart before giving any medicine, including the first dose of an antibiotic.</p>
<h2 id="when-in-doubt">When in doubt</h2>
<p>If a prescription is unclear, illegible or seems wrong, do not give the medicine. Clarify it with the prescriber and follow your institution's policy.</p>`,
    keyDefinitions: [
      { term: "Prescription", definition: "A written or electronic instruction from an authorised prescriber to give a medicine." },
      { term: "Adverse drug reaction", definition: "A harmful, unintended response to a medicine at normal doses." },
    ],
    concepts: [
      { title: "Checks, not memory", body: "Rights are checked against the chart and the patient each time, never from memory." },
    ],
    theories: [],
    clinicalApplications:
      "Before giving an antibiotic, check identity with two identifiers, confirm allergies, check the drug, dose, route and time against the prescription, then document and monitor for reactions.",
    revisionNotes:
      "Core rights: patient, drug, dose, route, time, documentation; plus reason, response and right to refuse. Ask about allergies. If in doubt, do not give: clarify.",
    references: [{ title: "Pharmacology for Nurses: A Pathophysiologic Approach (Adams, Holland & Urban)", publisher: "Pearson" }],
    activities: [
      { kind: "reflection", title: "Which right was missed?", body: "A nurse gives a correct dose of the correct drug to a patient in the right bed, but the patient had moved beds. Which right was missed, and how could it have been prevented?" },
    ],
  },
  {
    subject: "community-health-nursing",
    module: 0,
    slug: "determinants-of-health-and-the-family",
    title: "Determinants of health and the family as client",
    summary: "Why health depends on much more than health care, and why community nurses work with whole families.",
    minutes: 12,
    isFree: true,
    html: `
<h2 id="determinants">Determinants of health</h2>
<p>The determinants of health are the factors that shape the health of individuals and communities. Health care is only one of them. Others include:</p>
<ul>
<li>Income and social status.</li>
<li>Education and literacy.</li>
<li>Physical environment: safe water, sanitation, housing and air quality.</li>
<li>Employment and working conditions.</li>
<li>Social support networks.</li>
<li>Culture, gender and personal behaviours such as diet and smoking.</li>
<li>Access to health services.</li>
</ul>
<h2 id="family-as-client">The family as client</h2>
<p>In community health nursing the family is often treated as the unit of care. A family's beliefs, resources and routines strongly affect each member's health. For example, whether a child completes their immunisation schedule may depend on a caregiver's knowledge, distance to the clinic and the family's income.</p>
<h2 id="family-assessment">Assessing a family</h2>
<p>A family assessment usually covers family structure, roles and decision-making, health beliefs and practices, the home environment, finances and access to services. Tools such as a genogram (a family tree with health information) and an ecomap (the family's links with the community) can help.</p>`,
    keyDefinitions: [
      { term: "Determinants of health", definition: "The personal, social, economic and environmental factors that influence health." },
      { term: "Genogram", definition: "A diagram of a family across generations with health information." },
      { term: "Ecomap", definition: "A diagram of a family's relationships with community services and groups." },
    ],
    concepts: [
      { title: "Health happens where people live", body: "Most of what makes people healthy is outside the clinic." },
    ],
    theories: [],
    clinicalApplications:
      "On a home visit, look beyond the patient's illness: is there safe water, who makes health decisions, can the family afford transport to the clinic?",
    revisionNotes:
      "Determinants: income, education, environment, work, social support, culture and behaviour, access to care. Family as unit of care. Tools: genogram, ecomap.",
    references: [{ title: "Community/Public Health Nursing (Stanhope & Lancaster)", publisher: "Elsevier" }],
    activities: [
      { kind: "reflection", title: "Your community", body: "List three determinants of health that you think most affect people in your own community, and one thing a nurse could do about each." },
    ],
  },
  {
    subject: "nursing-ethics",
    module: 0,
    slug: "four-principles-of-health-care-ethics",
    title: "The four principles of health care ethics",
    summary: "Autonomy, beneficence, non-maleficence and justice, and how they guide decisions.",
    minutes: 12,
    isFree: true,
    html: `
<h2 id="the-principles">The four principles</h2>
<p>Beauchamp and Childress described four principles that are widely used to think through ethical questions in health care.</p>
<ul>
<li><strong>Autonomy:</strong> respecting a person's right to make informed decisions about their own care. This underpins informed consent and the right to refuse treatment.</li>
<li><strong>Beneficence:</strong> acting in the patient's best interests and doing good.</li>
<li><strong>Non-maleficence:</strong> avoiding harm. Many interventions carry some risk, so the expected benefit must outweigh the harm.</li>
<li><strong>Justice:</strong> fairness, including the fair distribution of limited resources and treating people equally without discrimination.</li>
</ul>
<h2 id="conflicts">When principles conflict</h2>
<p>The principles can pull in different directions. A patient with capacity who refuses a blood transfusion is exercising autonomy, while the team may believe the transfusion would be beneficial. In such cases, nurses discuss the situation with the team, make sure the patient is fully informed, document carefully and follow the law and institutional policy.</p>
<h2 id="other-values">Related professional values</h2>
<p>Confidentiality, veracity (truthfulness) and fidelity (keeping promises) are also central to nursing practice and appear in professional codes of conduct.</p>`,
    keyDefinitions: [
      { term: "Autonomy", definition: "The right of a person with capacity to make decisions about their own care." },
      { term: "Beneficence", definition: "The duty to act in the patient's best interests." },
      { term: "Non-maleficence", definition: "The duty to avoid causing harm." },
      { term: "Justice", definition: "Fairness in treatment and in the distribution of resources." },
    ],
    concepts: [
      { title: "Principles guide, they do not decide", body: "They help structure discussion; the final decision weighs the circumstances of each case." },
    ],
    theories: [
      { name: "Principlism (Beauchamp and Childress)", summary: "An approach to biomedical ethics based on four principles: autonomy, beneficence, non-maleficence and justice." },
    ],
    clinicalApplications:
      "Before any procedure, explain what you will do and why and check the patient agrees: this respects autonomy. Report unsafe practice: this protects patients from harm.",
    revisionNotes:
      "Four principles: autonomy, beneficence, non-maleficence, justice. Also confidentiality, veracity and fidelity. Conflicts are resolved through discussion, information, documentation and policy.",
    references: [
      { title: "Principles of Biomedical Ethics (Beauchamp & Childress)", publisher: "Oxford University Press" },
      { title: "The ICN Code of Ethics for Nurses", publisher: "International Council of Nurses", url: "https://www.icn.ch/" },
    ],
    activities: [
      { kind: "case_study", title: "A refusal", body: "A patient refuses their evening medicines. Which principle supports their right to refuse, and what should the nurse do next?" },
    ],
  },
];
