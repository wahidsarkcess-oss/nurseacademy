/**
 * SAMPLE practice questions, written for NurseAcademy to show how the exam
 * simulator works. They are practice material only: they are not official
 * examination papers, not past questions, and not approved by the Nursing and
 * Midwifery Council of Ghana. Answers follow widely taught nursing principles;
 * always check against current course notes and local protocols.
 *
 * Writing format: in `options`, the correct option(s) start with "*".
 */

export type SampleQuestionType = "single" | "multiple" | "true_false" | "short_answer" | "scenario";
export type SampleDifficulty = "easy" | "medium" | "hard";

export type SampleQuestion = {
  subject: string;
  topic: string;
  type: SampleQuestionType;
  difficulty: SampleDifficulty;
  stem: string;
  scenario: string;
  options: string[];
  correct: number[];
  accepted: string[];
  explanation: string;
};

type Base = { subject: string; topic: string; difficulty: SampleDifficulty; stem: string; explanation: string };

function parse(raw: string[]): { options: string[]; correct: number[] } {
  const correct: number[] = [];
  const options = raw.map((o, i) => {
    if (o.startsWith("*")) {
      correct.push(i);
      return o.slice(1).trim();
    }
    return o;
  });
  return { options, correct };
}

function choice(type: "single" | "multiple", b: Base & { options: string[] }): SampleQuestion {
  return { ...b, type, scenario: "", accepted: [], ...parse(b.options) };
}

const single = (b: Base & { options: string[] }) => choice("single", b);
const multiple = (b: Base & { options: string[] }) => choice("multiple", b);
const trueFalse = (b: Base & { answer: boolean }): SampleQuestion => ({
  subject: b.subject, topic: b.topic, difficulty: b.difficulty, stem: b.stem, explanation: b.explanation,
  type: "true_false", scenario: "", options: ["True", "False"], correct: [b.answer ? 0 : 1], accepted: [],
});
const short = (b: Base & { accepted: string[] }): SampleQuestion => ({
  ...b, type: "short_answer", scenario: "", options: [], correct: [], accepted: b.accepted,
});
const scenario = (b: Base & { scenario: string; options: string[] }): SampleQuestion => ({
  ...b, type: "scenario", accepted: [], ...parse(b.options),
});

const AP = "anatomy-and-physiology";
const FN = "fundamentals-of-nursing";
const PH = "pharmacology";
const MS = "medical-surgical-nursing";
const CH = "community-health-nursing";
const ET = "nursing-ethics";
const CS = "clinical-nursing-skills";

export const sampleQuestions: SampleQuestion[] = [
  // Anatomy and Physiology
  single({ subject: AP, topic: "Cells and tissues", difficulty: "easy",
    stem: "Which organelle is the main site of ATP production in the cell?",
    options: ["Ribosome", "*Mitochondrion", "Golgi apparatus", "Lysosome"],
    explanation: "Most ATP is made by aerobic respiration in the mitochondria (Krebs cycle and electron transport chain)." }),
  single({ subject: AP, topic: "Cardiovascular system", difficulty: "medium",
    stem: "Which valve lies between the left atrium and the left ventricle?",
    options: ["Tricuspid valve", "Pulmonary valve", "*Mitral (bicuspid) valve", "Aortic valve"],
    explanation: "The mitral valve separates the left atrium from the left ventricle. The tricuspid valve is on the right side." }),
  trueFalse({ subject: AP, topic: "Cardiovascular system", difficulty: "easy",
    stem: "The pulmonary veins carry oxygenated blood from the lungs to the left atrium.", answer: true,
    explanation: "The pulmonary veins are the only veins in the adult that carry oxygenated blood. They return it to the left atrium." }),
  multiple({ subject: AP, topic: "Homeostasis", difficulty: "medium",
    stem: "Which of the following are examples of negative feedback? Select all that apply.",
    options: ["*Control of body temperature", "*Control of blood glucose by insulin and glucagon", "Uterine contractions during labour", "*Baroreceptor control of blood pressure"],
    explanation: "Negative feedback reverses a change. Labour contractions are an example of positive feedback, where oxytocin release strengthens the change." }),
  single({ subject: AP, topic: "Respiratory system", difficulty: "easy",
    stem: "Where does gas exchange take place in the lungs?",
    options: ["Trachea", "Main bronchi", "*Alveoli", "Pleura"],
    explanation: "Oxygen and carbon dioxide diffuse across the thin walls of the alveoli and their surrounding capillaries." }),
  short({ subject: AP, topic: "Renal system", difficulty: "easy",
    stem: "What is the functional unit of the kidney called?",
    accepted: ["nephron", "the nephron", "nephrons"],
    explanation: "Each kidney contains around a million nephrons, which filter blood and form urine." }),
  single({ subject: AP, topic: "Endocrine system", difficulty: "hard",
    stem: "Antidiuretic hormone (ADH) is released into the blood from which gland?",
    options: ["Anterior pituitary", "*Posterior pituitary", "Adrenal cortex", "Thyroid gland"],
    explanation: "ADH is made in the hypothalamus, stored in the posterior pituitary and released from there." }),
  scenario({ subject: AP, topic: "Nervous system", difficulty: "medium",
    scenario: "A patient has had a stroke that damaged the motor cortex on the left side of the brain.",
    stem: "Where would you expect muscle weakness?",
    options: ["Left side of the body", "*Right side of the body", "Both legs only", "The face only"],
    explanation: "Most motor fibres cross to the opposite side in the medulla, so damage on the left side of the brain weakens the right side of the body." }),

  // Fundamentals of Nursing
  single({ subject: FN, topic: "Nursing process", difficulty: "easy",
    stem: "What is the first step of the nursing process?",
    options: ["*Assessment", "Nursing diagnosis", "Planning", "Evaluation"],
    explanation: "The nursing process runs Assessment, Diagnosis, Planning, Implementation and Evaluation. Everything else depends on a good assessment." }),
  single({ subject: FN, topic: "Nursing process", difficulty: "medium",
    stem: "Which goal is written in a SMART format?",
    options: ["The patient will feel better", "*The patient will walk 20 metres with a frame twice a day by day 3 after surgery", "Encourage the patient to mobilise", "The patient will understand the diet"],
    explanation: "A SMART goal is Specific, Measurable, Achievable, Realistic (some textbooks say Relevant) and Time-bound. Only the walking goal states what, how much and by when." }),
  multiple({ subject: FN, topic: "Infection prevention", difficulty: "easy",
    stem: "Under the WHO 'My 5 Moments for Hand Hygiene', when should you clean your hands? Select all that apply.",
    options: ["*Before touching a patient", "*After touching a patient's surroundings", "*Before a clean or aseptic procedure", "Only when your hands look dirty"],
    explanation: "The five moments are: before touching a patient, before a clean or aseptic procedure, after body fluid exposure risk, after touching a patient, and after touching patient surroundings." }),
  trueFalse({ subject: FN, topic: "Infection prevention", difficulty: "easy",
    stem: "Alcohol-based hand rub is the preferred method when hands are visibly soiled.", answer: false,
    explanation: "Wash with soap and water when hands are visibly dirty. Hand rub is preferred when hands are not visibly soiled." }),
  single({ subject: FN, topic: "Vital signs", difficulty: "easy",
    stem: "An adult's pulse is 112 beats per minute at rest. How is this described?",
    options: ["Bradycardia", "*Tachycardia", "Within the usual adult range", "Pulse deficit"],
    explanation: "A resting adult pulse above about 100 beats per minute is called tachycardia. Always interpret it with the patient's condition and local charts." }),
  single({ subject: FN, topic: "Pressure injury prevention", difficulty: "medium",
    stem: "Which tool is commonly used to assess a patient's risk of developing pressure injuries?",
    options: ["Glasgow Coma Scale", "*Braden Scale", "Apgar score", "Morse Fall Scale"],
    explanation: "The Braden Scale scores sensory perception, moisture, activity, mobility, nutrition and friction/shear. Some institutions use Waterlow or Norton instead." }),
  short({ subject: FN, topic: "Nursing process", difficulty: "easy",
    stem: "The nursing process is Assessment, Diagnosis, Planning, Implementation and which final step?",
    accepted: ["evaluation", "evaluate", "evaluating"],
    explanation: "Evaluation checks whether the goals were met and feeds back into reassessment." }),
  scenario({ subject: FN, topic: "Patient safety", difficulty: "medium",
    scenario: "Mrs A, 78, has just been admitted. She becomes confused at night and has fallen twice at home this year.",
    stem: "Which action is the best first step to reduce her risk of falling on the ward?",
    options: ["Raise both bed rails and leave her to sleep", "*Complete a falls risk assessment and put agreed measures in place, such as a low bed, call bell in reach and non-slip footwear", "Ask for a sedative so she sleeps through the night", "Restrict her fluids so she does not need the toilet at night"],
    explanation: "Assess first, then use individual measures. Bed rails can cause injury in confused patients, and sedation or fluid restriction cause harm." }),

  // Pharmacology
  single({ subject: PH, topic: "Medication safety", difficulty: "easy",
    stem: "Which of these is NOT one of the commonly taught 'rights' of medication administration?",
    options: ["Right patient", "Right route", "Right time", "*Right price"],
    explanation: "Commonly taught rights include patient, drug, dose, route, time and documentation. Cost is not one of them." }),
  single({ subject: PH, topic: "Pharmacokinetics", difficulty: "medium",
    stem: "What does 'first-pass metabolism' describe?",
    options: ["Removal of a drug by the kidneys", "*Breakdown of an oral drug by the liver before it reaches the general circulation", "Binding of a drug to plasma proteins", "The time taken for a drug's level to halve"],
    explanation: "Drugs absorbed from the gut travel to the liver in the portal vein, where some is metabolised before reaching the rest of the body." }),
  single({ subject: PH, topic: "Pharmacokinetics", difficulty: "medium",
    stem: "The half-life of a drug is the time it takes for:",
    options: ["*Its plasma concentration to fall by half", "It to start working", "Half the dose to be absorbed", "The drug to reach its peak effect"],
    explanation: "Half-life describes how quickly the plasma concentration falls and helps explain dosing intervals." }),
  trueFalse({ subject: PH, topic: "Drug classes", difficulty: "medium",
    stem: "Beta-blockers typically lower the heart rate.", answer: true,
    explanation: "Blocking beta-1 receptors in the heart slows the heart rate, which is why the pulse is checked before giving them." }),
  multiple({ subject: PH, topic: "Adverse effects", difficulty: "medium",
    stem: "Which are common adverse effects of opioid analgesics that nurses monitor for? Select all that apply.",
    options: ["*Constipation", "*Respiratory depression", "*Drowsiness", "Increased blood glucose"],
    explanation: "Opioids commonly cause constipation, drowsiness, nausea and, most seriously, respiratory depression." }),
  single({ subject: PH, topic: "Antidotes", difficulty: "hard",
    stem: "Naloxone is used to reverse the effects of which class of drug?",
    options: ["Benzodiazepines", "*Opioids", "Vitamin K antagonists", "Beta-blockers"],
    explanation: "Naloxone is an opioid antagonist. Flumazenil reverses benzodiazepines and vitamin K reverses warfarin." }),
  short({ subject: PH, topic: "Pharmacodynamics", difficulty: "medium",
    stem: "What is a drug called that binds to a receptor and blocks it without activating it?",
    accepted: ["antagonist", "an antagonist", "receptor antagonist", "a receptor antagonist"],
    explanation: "An antagonist occupies the receptor and prevents an agonist from acting." }),
  scenario({ subject: PH, topic: "Medication safety", difficulty: "hard",
    scenario: "You are about to give a prescribed dose of oral amoxicillin. The patient says: 'Last time I took penicillin I got a rash and my lips swelled.'",
    stem: "What should you do first?",
    options: ["Give the dose, because the rash was probably unrelated", "*Withhold the dose, document the reported allergy and inform the prescriber", "Give half the dose and watch closely", "Give an antihistamine together with the dose"],
    explanation: "Amoxicillin is a penicillin. A reported reaction with lip swelling may be serious allergy, so the dose is withheld and the prescriber informed." }),

  // Medical-Surgical Nursing
  single({ subject: MS, topic: "Diabetes", difficulty: "medium",
    stem: "Which group of signs is most typical of hypoglycaemia?",
    options: ["*Sweating, shaking, confusion and a fast pulse", "Passing a lot of urine, thirst and fruity breath", "A slow pulse and warm dry skin", "Fever and a productive cough"],
    explanation: "Low blood glucose triggers adrenaline release (sweating, tremor, fast pulse) and starves the brain of glucose (confusion)." }),
  single({ subject: MS, topic: "Respiratory care", difficulty: "easy",
    stem: "Which position usually helps a breathless patient breathe more easily?",
    options: ["*Sitting upright (high Fowler's position)", "Lying flat on the back", "Head-down tilt (Trendelenburg)", "Lying face down with legs raised"],
    explanation: "Sitting upright lets the diaphragm move down more freely and improves lung expansion." }),
  trueFalse({ subject: MS, topic: "Post-operative care", difficulty: "easy",
    stem: "Early mobilisation after surgery helps reduce the risk of deep vein thrombosis.", answer: true,
    explanation: "Moving the legs and walking early keeps blood flowing in the leg veins, reducing stasis." }),
  multiple({ subject: MS, topic: "Post-operative care", difficulty: "medium",
    stem: "Which signs may suggest a surgical wound infection? Select all that apply.",
    options: ["*Spreading redness around the wound", "*Pus-like discharge", "*Fever", "Clean wound edges that are coming together"],
    explanation: "Redness, heat, swelling, increasing pain, discharge and fever can all point to infection. Well-closed edges are a sign of healing." }),
  single({ subject: MS, topic: "Fluid and electrolytes", difficulty: "hard",
    stem: "Which electrolyte imbalance is most associated with tall, peaked T waves on an ECG?",
    options: ["Low potassium", "*High potassium", "Low sodium", "High calcium"],
    explanation: "Hyperkalaemia causes peaked T waves and can lead to dangerous arrhythmias, so it needs urgent review." }),
  single({ subject: MS, topic: "Hypertension", difficulty: "easy",
    stem: "Which lifestyle advice is appropriate for a person with high blood pressure?",
    options: ["*Reduce salt in the diet", "Drink more alcohol to relax", "Avoid all physical activity", "Add extra salt to every meal"],
    explanation: "Lower salt intake, regular activity, a healthy weight and limited alcohol all help lower blood pressure." }),
  short({ subject: MS, topic: "Shock", difficulty: "hard",
    stem: "What is the name for shock caused by severe loss of blood or body fluid?",
    accepted: ["hypovolaemic shock", "hypovolemic shock", "hypovolaemic", "hypovolemic", "haemorrhagic shock", "hemorrhagic shock"],
    explanation: "Hypovolaemic shock follows loss of circulating volume, for example from bleeding, burns or severe diarrhoea." }),
  scenario({ subject: MS, topic: "Post-operative care", difficulty: "hard",
    scenario: "Mr K had abdominal surgery 4 hours ago. His pulse has risen from 80 to 118, his blood pressure has fallen from 128/80 to 92/58, he is pale and clammy, and his dressing is heavily blood-stained.",
    stem: "What is the most appropriate immediate action?",
    options: ["Recheck his observations in 4 hours", "*Escalate urgently to the surgical team and start your ward's deterioration response", "Give him oral fluids and reassure him", "Remove the dressing and leave the wound open to air"],
    explanation: "These are signs of bleeding and possible hypovolaemic shock. Follow your local early warning and escalation protocol without delay." }),

  // Community Health Nursing
  single({ subject: CH, topic: "Primary health care", difficulty: "easy",
    stem: "The Alma-Ata Declaration of 1978 is best known for promoting:",
    options: ["*Primary health care as the key to 'Health for All'", "Hospital-based specialist care", "Private health insurance", "Traditional medicine only"],
    explanation: "The Alma-Ata Declaration identified primary health care as the main way to achieve health for all." }),
  single({ subject: CH, topic: "Community diagnosis", difficulty: "medium",
    stem: "What is the main purpose of a community diagnosis?",
    options: ["*To identify a community's health needs and resources so services can be planned", "To diagnose individual patients in their homes", "To replace hospital records", "To decide which families may use the clinic"],
    explanation: "A community diagnosis gathers data on the population, environment, health problems and resources to plan priorities with the community." }),
  trueFalse({ subject: CH, topic: "Immunisation", difficulty: "easy",
    stem: "High vaccination coverage (herd immunity) can help protect people who cannot be vaccinated.", answer: true,
    explanation: "When most people are immune, a disease spreads less, which protects babies too young to vaccinate and people with some medical conditions." }),
  multiple({ subject: CH, topic: "Water and sanitation", difficulty: "medium",
    stem: "Which measures help prevent the spread of cholera in a community? Select all that apply.",
    options: ["*Safe drinking water, treated or boiled", "*Handwashing with soap", "*Safe disposal of faeces", "Avoiding mosquito bites"],
    explanation: "Cholera spreads by the faecal-oral route. Mosquito control prevents diseases such as malaria, not cholera." }),
  single({ subject: CH, topic: "Home visiting", difficulty: "easy",
    stem: "On arriving for a home visit, what should the community health nurse do first?",
    options: ["*Introduce themselves, explain the purpose of the visit and ask for consent", "Begin a physical examination straight away", "Inspect the kitchen and toilet", "Give health education to the neighbours"],
    explanation: "Building trust and gaining consent come first. The family has the right to decide what happens in their home." }),
  single({ subject: CH, topic: "Levels of prevention", difficulty: "medium",
    stem: "Screening adults for high blood pressure at a market is an example of:",
    options: ["Primary prevention", "*Secondary prevention", "Tertiary prevention", "Rehabilitation"],
    explanation: "Secondary prevention detects disease early, before complications. Primary prevention stops disease starting; tertiary limits disability." }),
  short({ subject: CH, topic: "Levels of prevention", difficulty: "medium",
    stem: "Immunisation is an example of which level of prevention: primary, secondary or tertiary?",
    accepted: ["primary", "primary prevention"],
    explanation: "Immunisation prevents disease from occurring, which is primary prevention." }),
  scenario({ subject: CH, topic: "Outbreak response", difficulty: "medium",
    scenario: "Several children in one community have developed watery diarrhoea over two days. Most families collect water from the same stream.",
    stem: "Which action should the community health nurse take first?",
    options: ["Wait to see whether more cases appear", "*Report the cluster to the district health team as surveillance procedures require, and advise on safe water and oral rehydration", "Give antibiotics to every family", "Close the local school without telling anyone"],
    explanation: "A cluster of cases with a shared water source may be an outbreak. Prompt reporting lets the district respond, while safe water and ORS protect families." }),

  // Nursing Ethics
  single({ subject: ET, topic: "Ethical principles", difficulty: "easy",
    stem: "Which ethical principle means 'do no harm'?",
    options: ["Beneficence", "*Non-maleficence", "Justice", "Autonomy"],
    explanation: "Non-maleficence is the duty to avoid causing harm. Beneficence is the duty to do good." }),
  single({ subject: ET, topic: "Ethical principles", difficulty: "easy",
    stem: "Respecting a competent adult's decision to refuse treatment reflects which principle?",
    options: ["*Autonomy", "Justice", "Fidelity", "Veracity"],
    explanation: "Autonomy is the right of a person with capacity to make decisions about their own care, even when others disagree." }),
  trueFalse({ subject: ET, topic: "Confidentiality", difficulty: "medium",
    stem: "You may tell a patient's relatives their diagnosis without the patient's consent if the relatives ask politely.", answer: false,
    explanation: "Information belongs to the patient. Share it only with consent or where law or policy clearly allows." }),
  multiple({ subject: ET, topic: "Consent", difficulty: "medium",
    stem: "For consent to be valid, which conditions must be met? Select all that apply.",
    options: ["*The person has the capacity to decide", "*The decision is voluntary, without pressure", "*The person has been given enough information", "A relative signs on behalf of an adult who has capacity"],
    explanation: "Valid consent needs capacity, enough information and a voluntary decision. An adult with capacity gives their own consent." }),
  single({ subject: ET, topic: "Ethical principles", difficulty: "medium",
    stem: "Sharing scarce resources fairly between patients relates mainly to which principle?",
    options: ["*Justice", "Beneficence", "Veracity", "Autonomy"],
    explanation: "Justice concerns fairness, including the fair distribution of time, equipment and services." }),
  single({ subject: ET, topic: "Professional conduct", difficulty: "medium",
    stem: "Telling patients the truth about their condition is linked to which principle?",
    options: ["*Veracity", "Fidelity", "Justice", "Paternalism"],
    explanation: "Veracity is the duty of truthfulness. Fidelity is keeping promises and being loyal to commitments." }),
  short({ subject: ET, topic: "Ethical principles", difficulty: "easy",
    stem: "Name the ethical principle of doing good and acting in the patient's best interests.",
    accepted: ["beneficence"],
    explanation: "Beneficence means acting to benefit the patient." }),
  scenario({ subject: ET, topic: "Confidentiality", difficulty: "hard",
    scenario: "A colleague posts a photo from the ward on social media. A patient's face and name board can be seen in the background.",
    stem: "What is the most appropriate response?",
    options: ["Ignore it, because it was not your post", "*Ask the colleague to remove it at once and report the breach as your institution's policy requires", "Share it with others to warn them", "Comment publicly on the post to point out the mistake"],
    explanation: "This is a confidentiality breach. Act quickly to limit harm and report it so the institution can respond properly." }),

  // Clinical Nursing Skills
  single({ subject: CS, topic: "Vital signs", difficulty: "easy",
    stem: "Why is it best not to tell a patient you are counting their breathing?",
    options: ["*People often change their breathing when they know it is being counted", "It saves time", "It is against policy to explain observations", "Breathing cannot be counted while the patient is awake"],
    explanation: "Count respirations discreetly, for example while appearing to take the pulse, to get a true rate." }),
  single({ subject: CS, topic: "Blood pressure", difficulty: "medium",
    stem: "What happens if the blood pressure cuff is too small for the patient's arm?",
    options: ["*The reading may be falsely high", "The reading may be falsely low", "It makes no difference", "The pulse cannot be felt"],
    explanation: "A cuff that is too small needs more pressure to compress the artery, giving a falsely high reading." }),
  trueFalse({ subject: CS, topic: "Patient positioning", difficulty: "easy",
    stem: "The recovery position is used for a person who is unresponsive but breathing normally.", answer: true,
    explanation: "It keeps the airway open and lets fluids drain from the mouth. If the person is not breathing normally, start CPR." }),
  multiple({ subject: CS, topic: "Aseptic technique", difficulty: "medium",
    stem: "Which actions are part of an aseptic technique for a wound dressing? Select all that apply.",
    options: ["*Hand hygiene before and after the procedure", "*Not touching the key parts of sterile items", "*Preparing a clean working surface", "Reusing gauze from the previous dressing"],
    explanation: "Aseptic technique protects key parts and key sites from contamination. Used gauze is discarded." }),
  single({ subject: CS, topic: "Basic life support", difficulty: "medium",
    stem: "In adult basic life support, what is the usual ratio of chest compressions to rescue breaths?",
    options: ["15:2", "*30:2", "5:1", "10:2"],
    explanation: "Current adult basic life support guidance uses 30 compressions to 2 breaths. Follow your institution's resuscitation training." }),
  single({ subject: CS, topic: "Pulse oximetry", difficulty: "medium",
    stem: "Which factor can make a pulse oximeter reading unreliable?",
    options: ["*Cold hands with poor circulation", "The patient talking", "The room lights being off", "The patient lying down"],
    explanation: "Poor peripheral circulation, movement and some nail coverings can affect the probe's signal. Oximeters can also read falsely high in people with darker skin, so low oxygen can be missed: always look at the whole patient, including breathing rate, effort and colour, and check a blood gas where one is available." }),
  short({ subject: CS, topic: "Patient assessment", difficulty: "easy",
    stem: "In the ABCDE approach to an acutely ill patient, what does 'A' stand for?",
    accepted: ["airway", "the airway"],
    explanation: "ABCDE is Airway, Breathing, Circulation, Disability and Exposure." }),
  scenario({ subject: CS, topic: "Patient safety", difficulty: "medium",
    scenario: "You find a patient on the floor beside the bed. They are awake, say their hip hurts badly, and their right leg looks shorter and turned outwards.",
    stem: "What should you do?",
    options: ["Help them stand and walk back to bed", "*Do not move them yet; call for help, assess them and follow the post-fall protocol before any lift", "Lift them into bed by the arms with a colleague", "Give them a drink and leave them to rest"],
    explanation: "A shortened, outwardly rotated leg suggests a hip fracture. Moving them unsafely can worsen the injury." }),

  // Maternal and Child Health
  single({ subject: "maternal-and-child-health", topic: "Antenatal care", difficulty: "medium",
    stem: "Which supplement is commonly recommended before conception and in early pregnancy to reduce neural tube defects?",
    options: ["*Folic acid", "Vitamin K", "Vitamin C", "Zinc"],
    explanation: "Folic acid taken before and in early pregnancy reduces the risk of neural tube defects such as spina bifida." }),
  trueFalse({ subject: "maternal-and-child-health", topic: "Breastfeeding", difficulty: "easy",
    stem: "Exclusive breastfeeding is recommended for about the first six months of life.", answer: true,
    explanation: "WHO recommends exclusive breastfeeding for six months, then continued breastfeeding with safe complementary foods." }),
  single({ subject: "maternal-and-child-health", topic: "Child growth", difficulty: "easy",
    stem: "Which tool is used to monitor a child's growth over time?",
    options: ["*A growth chart", "A partograph", "The Braden Scale", "The Glasgow Coma Scale"],
    explanation: "Plotting weight and height on a growth chart shows whether a child is following a healthy pattern." }),

  // Midwifery
  single({ subject: "midwifery", topic: "Labour", difficulty: "medium",
    stem: "Which chart is used to record the progress of labour?",
    options: ["*Partograph", "Growth chart", "Fluid balance chart", "Pain diary"],
    explanation: "The partograph records cervical dilatation, contractions, fetal heart rate and maternal observations over time." }),
  single({ subject: "midwifery", topic: "Newborn assessment", difficulty: "medium",
    stem: "When is the Apgar score usually assessed?",
    options: ["*At 1 and 5 minutes after birth", "At 10 and 30 minutes after birth", "At 1 hour after birth", "At discharge"],
    explanation: "Apgar is scored at 1 and 5 minutes, and repeated later if the score is low." }),
  multiple({ subject: "midwifery", topic: "Postpartum haemorrhage", difficulty: "hard",
    stem: "Which are recognised causes of postpartum haemorrhage in the '4 Ts'? Select all that apply.",
    options: ["*Tone (a poorly contracted uterus)", "*Trauma", "*Tissue (retained placenta or membranes)", "Temperature"],
    explanation: "The 4 Ts are Tone, Trauma, Tissue and Thrombin (clotting problems). Uterine atony is the most common cause." }),

  // Paediatric Nursing
  single({ subject: "paediatric-nursing", topic: "Dehydration", difficulty: "medium",
    stem: "Which sign suggests dehydration in an infant?",
    options: ["*A sunken fontanelle", "A bulging fontanelle", "Many heavy wet nappies", "A moist mouth"],
    explanation: "A sunken fontanelle, dry mouth, fewer wet nappies and lethargy suggest dehydration. In IMNCI, the assessment used for sick children in Ghana, dehydration is classified by the child's general condition (restless and irritable, or lethargic), sunken eyes, how the child drinks (eagerly, or poorly) and a skin pinch that goes back slowly. A bulging fontanelle needs urgent review for other causes." }),
  trueFalse({ subject: "paediatric-nursing", topic: "Child development", difficulty: "medium",
    stem: "Most infants can sit without support by around 6 to 9 months of age.", answer: true,
    explanation: "Sitting unsupported usually develops in this period. Children vary, so look at overall developmental progress." }),
  single({ subject: "paediatric-nursing", topic: "Immunisation", difficulty: "medium",
    stem: "Which approach helps reduce an infant's distress during vaccination?",
    options: ["*Letting the parent hold and comfort the baby, or breastfeed during the injection", "Holding the baby down alone on a couch", "Sending the parent out of the room", "Giving the injection while the baby sleeps without telling the parent"],
    explanation: "Holding, comforting and breastfeeding reduce pain and distress during injections." }),

  // Mental Health Nursing
  single({ subject: "mental-health-nursing", topic: "Therapeutic communication", difficulty: "easy",
    stem: "Which response shows active listening?",
    options: ["*'Tell me more about what has been worrying you.'", "'Don't worry, everything will be fine.'", "'You shouldn't feel that way.'", "'Why did you do that?'"],
    explanation: "Open, non-judgemental invitations encourage the person to share. False reassurance and 'why' questions can shut conversation down." }),
  trueFalse({ subject: "mental-health-nursing", topic: "Risk assessment", difficulty: "medium",
    stem: "Asking a person directly about suicidal thoughts increases their risk of suicide.", answer: false,
    explanation: "Evidence shows that asking directly does not increase risk and can open the way to support. Follow your service's risk assessment process." }),
  single({ subject: "mental-health-nursing", topic: "Mental state examination", difficulty: "medium",
    stem: "In a mental state examination, hearing voices that others cannot hear is recorded under:",
    options: ["*Perception", "Mood", "Cognition", "Appearance"],
    explanation: "Hallucinations are disturbances of perception." }),

  // Psychiatric Nursing
  single({ subject: "psychiatric-nursing", topic: "Psychosis", difficulty: "medium",
    stem: "A fixed, false belief that is not shared by others in the person's culture is called:",
    options: ["*A delusion", "A hallucination", "An illusion", "An obsession"],
    explanation: "A delusion is a belief held firmly despite evidence against it and not explained by culture." }),
  single({ subject: "psychiatric-nursing", topic: "Medicine side effects", difficulty: "hard",
    stem: "Inner restlessness and being unable to sit still in a person taking antipsychotic medicine is called:",
    options: ["*Akathisia", "Acute dystonia", "Tardive dyskinesia", "Catatonia"],
    explanation: "Akathisia is a distressing side effect that should be reported, as it can be mistaken for agitation." }),
  trueFalse({ subject: "psychiatric-nursing", topic: "De-escalation", difficulty: "easy",
    stem: "Speaking calmly and giving the person physical space are part of verbal de-escalation.", answer: true,
    explanation: "A calm voice, open posture, space and listening help reduce tension safely." }),

  // Nursing Research
  single({ subject: "nursing-research", topic: "Research design", difficulty: "medium",
    stem: "Which design is generally strongest for testing whether an intervention causes an effect?",
    options: ["*Randomised controlled trial", "Case report", "Cross-sectional survey", "Expert opinion"],
    explanation: "Random allocation balances other factors between groups, so differences are more likely due to the intervention." }),
  single({ subject: "nursing-research", topic: "Research ethics", difficulty: "easy",
    stem: "What must researchers obtain from participants before they take part in a study?",
    options: ["*Informed consent", "Payment", "Their medical records without asking", "A signed promise to finish the study"],
    explanation: "Participants must agree freely with enough information, and may withdraw at any time." }),
  short({ subject: "nursing-research", topic: "Sampling", difficulty: "medium",
    stem: "What term describes the whole group about which a researcher wants to draw conclusions?",
    accepted: ["population", "the population", "target population", "study population"],
    explanation: "The sample is drawn from the population, and results are generalised back to it." }),

  // Nursing Leadership and Management
  single({ subject: "nursing-leadership-and-management", topic: "Delegation", difficulty: "medium",
    stem: "When a registered nurse delegates a task, who is accountable for the decision to delegate?",
    options: ["*The registered nurse who delegated", "Only the person who received the task", "The patient", "No one, once the task is handed over"],
    explanation: "The delegating nurse is accountable for delegating appropriately; the person accepting is accountable for how they carry it out." }),
  single({ subject: "nursing-leadership-and-management", topic: "Leadership styles", difficulty: "easy",
    stem: "A leader who involves the team in decisions is using which style?",
    options: ["*Democratic (participative)", "Autocratic", "Laissez-faire", "Bureaucratic"],
    explanation: "Democratic leaders share decision-making, which can improve ownership and morale." }),
  trueFalse({ subject: "nursing-leadership-and-management", topic: "Communication", difficulty: "easy",
    stem: "A structured handover tool such as SBAR helps reduce communication errors.", answer: true,
    explanation: "SBAR (Situation, Background, Assessment, Recommendation) gives handovers a clear, shared structure." }),

  // Pathophysiology
  single({ subject: "pathophysiology", topic: "Inflammation", difficulty: "easy",
    stem: "Which of these is NOT a classic sign of acute inflammation?",
    options: ["Redness", "Heat", "Swelling", "*Cyanosis"],
    explanation: "The classic signs are redness, heat, swelling, pain and loss of function. Cyanosis is a sign of poor oxygenation." }),
  single({ subject: "pathophysiology", topic: "Diabetes", difficulty: "hard",
    stem: "Type 1 diabetes mellitus is mainly caused by:",
    options: ["*Autoimmune destruction of the insulin-producing beta cells of the pancreas", "Insulin resistance from excess body weight alone", "Too much glucagon", "Kidney failure"],
    explanation: "In type 1 diabetes the body produces little or no insulin. Type 2 is mainly linked to insulin resistance." }),
  short({ subject: "pathophysiology", topic: "Cell injury", difficulty: "medium",
    stem: "What is the term for death of tissue caused by loss of its blood supply?",
    accepted: ["infarction", "an infarction", "infarct", "ischaemic necrosis", "ischemic necrosis"],
    explanation: "An infarct is an area of tissue death due to ischaemia, as in a myocardial infarction." }),

  // Nutrition and Dietetics
  single({ subject: "nutrition-and-dietetics", topic: "Nutrients", difficulty: "easy",
    stem: "Which nutrient is the body's main source of energy in most diets?",
    options: ["*Carbohydrates", "Vitamins", "Minerals", "Water"],
    explanation: "Carbohydrates are broken down to glucose, the main fuel for most cells." }),
  single({ subject: "nutrition-and-dietetics", topic: "Deficiencies", difficulty: "medium",
    stem: "Vitamin A deficiency most commonly causes:",
    options: ["*Night blindness", "Scurvy", "Rickets", "Pellagra"],
    explanation: "Vitamin A is needed for vision in dim light. Scurvy is vitamin C deficiency and rickets is vitamin D deficiency." }),
  trueFalse({ subject: "nutrition-and-dietetics", topic: "Malnutrition", difficulty: "medium",
    stem: "A child with kwashiorkor may have pitting oedema of both feet.", answer: true,
    explanation: "Bilateral pitting oedema is a key sign of kwashiorkor (oedematous malnutrition)." }),

  // Health Assessment
  single({ subject: "health-assessment", topic: "History taking", difficulty: "easy",
    stem: "Which of these is an open question?",
    options: ["*'How have you been feeling since yesterday?'", "'Do you have pain?'", "'Is the pain sharp?'", "'Did you sleep?'"],
    explanation: "Open questions invite the person to describe things in their own words." }),
  single({ subject: "health-assessment", topic: "Neurological assessment", difficulty: "medium",
    stem: "What is the highest possible score on the Glasgow Coma Scale?",
    options: ["*15", "10", "3", "20"],
    explanation: "The GCS runs from 3 to 15, adding eye, verbal and motor responses." }),
  single({ subject: "health-assessment", topic: "Physical examination", difficulty: "medium",
    stem: "For most body systems, what is the usual order of examination techniques?",
    options: ["*Inspection, palpation, percussion, auscultation", "Auscultation, inspection, palpation, percussion", "Palpation, inspection, auscultation, percussion", "Percussion, palpation, inspection, auscultation"],
    explanation: "The abdomen is the usual exception: auscultate before palpating so bowel sounds are not changed." }),

  // Emergency Nursing
  single({ subject: "emergency-nursing", topic: "Triage", difficulty: "easy",
    stem: "What is the main purpose of triage in an emergency unit?",
    options: ["*To prioritise patients by how urgently they need care", "To see patients in order of arrival", "To decide who pays first", "To discharge patients quickly"],
    explanation: "Triage sorts patients by clinical urgency so the sickest are seen first." }),
  single({ subject: "emergency-nursing", topic: "Anaphylaxis", difficulty: "medium",
    stem: "Which sign suggests anaphylaxis rather than a mild allergic reaction?",
    options: ["*Difficulty breathing or swelling of the throat", "A small itchy rash on one arm", "Sneezing only", "Watery eyes only"],
    explanation: "Airway, breathing or circulation problems after exposure to a trigger suggest anaphylaxis, an emergency. Call for help and give intramuscular adrenaline at once; it is the first-line treatment." }),
  multiple({ subject: "emergency-nursing", topic: "Burns", difficulty: "hard",
    stem: "Which are appropriate first aid steps for a thermal burn? Select all that apply.",
    options: ["*Cool the burn under cool running water for 20 minutes", "*Remove jewellery near the burn if it is not stuck", "*Cover with a clean, non-fluffy dressing or cling film", "Apply butter or toothpaste"],
    explanation: "Cool the burn with cool running water for 20 minutes, starting as soon as possible (it still helps up to 3 hours after the burn), and keep the rest of the person warm. Never use ice or iced water. Remove items that could constrict swelling and cover loosely. Butter and toothpaste trap heat and raise infection risk. Large, deep, facial, hand, genital or electrical burns need medical care." }),

  // Critical Care Nursing
  single({ subject: "critical-care-nursing", topic: "Early warning scores", difficulty: "medium",
    stem: "What is the main purpose of an early warning score?",
    options: ["*To spot clinical deterioration early and prompt escalation", "To replace clinical judgement", "To decide when to discharge a patient", "To calculate medicine doses"],
    explanation: "Early warning scores turn observations into a score that triggers a set response. They support, not replace, clinical judgement." }),
  trueFalse({ subject: "critical-care-nursing", topic: "Early warning scores", difficulty: "medium",
    stem: "If a patient's early warning score is low, a nurse's concern about them can be ignored.", answer: false,
    explanation: "Concern from the nurse, the patient or family is a valid reason to escalate, whatever the score." }),
  single({ subject: "critical-care-nursing", topic: "Ventilator care", difficulty: "hard",
    stem: "Which position is commonly used to help prevent ventilator-associated pneumonia?",
    options: ["*Head of the bed raised to about 30 to 45 degrees", "Lying completely flat", "Head-down tilt", "Lying face down at all times"],
    explanation: "Raising the head of the bed reduces aspiration of stomach contents, unless contraindicated." }),

  // Geriatric Nursing
  single({ subject: "geriatric-nursing", topic: "Delirium", difficulty: "medium",
    stem: "Which feature best distinguishes delirium from dementia?",
    options: ["*Sudden onset with fluctuating attention", "Gradual decline over several years", "Memory loss alone", "Always permanent"],
    explanation: "Delirium starts over hours or days and fluctuates. It needs a search for causes such as infection, medicines or dehydration." }),
  trueFalse({ subject: "geriatric-nursing", topic: "Falls", difficulty: "easy",
    stem: "Taking many medicines (polypharmacy) can increase an older person's risk of falls.", answer: true,
    explanation: "Sedating medicines, blood pressure medicines and interactions can all raise falls risk, so medicine reviews matter." }),
  single({ subject: "geriatric-nursing", topic: "Pressure care", difficulty: "medium",
    stem: "Which measure helps prevent pressure injuries in an older person who is confined to bed?",
    options: ["*Regular repositioning", "Massaging reddened bony areas", "Using a ring cushion", "Keeping the skin damp"],
    explanation: "Repositioning relieves pressure. Massaging red areas and ring cushions can damage tissue further." }),

  // Reproductive Health
  single({ subject: "reproductive-health", topic: "Family planning", difficulty: "easy",
    stem: "Which contraceptive method also helps protect against sexually transmitted infections?",
    options: ["*Male or female condoms", "Combined oral contraceptive pill", "Intrauterine device", "Contraceptive implant"],
    explanation: "Barrier methods reduce STI transmission. Other methods prevent pregnancy but not infection." }),
  trueFalse({ subject: "reproductive-health", topic: "Cervical screening", difficulty: "medium",
    stem: "Cervical screening aims to find cell changes before cancer develops.", answer: true,
    explanation: "Screening detects precancerous changes that can be treated early." }),
  single({ subject: "reproductive-health", topic: "Sexually transmitted infections", difficulty: "medium",
    stem: "Which is a key part of managing a sexually transmitted infection?",
    options: ["*Treating and notifying sexual partners as local guidance advises", "Treating the patient only", "Advising the patient to stop all medicines", "Avoiding any follow-up"],
    explanation: "Partner notification and treatment prevent reinfection and further spread." }),

  // Public Health
  single({ subject: "public-health", topic: "Determinants of health", difficulty: "easy",
    stem: "Which of these is a social determinant of health?",
    options: ["*Level of education", "Blood group", "Eye colour", "Height"],
    explanation: "Social determinants include education, income, housing, work and access to services." }),
  single({ subject: "public-health", topic: "Communicable diseases", difficulty: "easy",
    stem: "Malaria is spread to humans mainly by:",
    options: ["*Bites of infected female Anopheles mosquitoes", "Contaminated drinking water", "Coughing and sneezing", "Touching an infected person"],
    explanation: "The Plasmodium parasite is passed on when an infected female Anopheles mosquito feeds." }),
  trueFalse({ subject: "public-health", topic: "Communicable diseases", difficulty: "easy",
    stem: "Sleeping under insecticide-treated nets reduces malaria transmission.", answer: true,
    explanation: "Treated nets prevent bites at night and kill mosquitoes that land on them." }),

  // Epidemiology
  single({ subject: "epidemiology", topic: "Measures of disease", difficulty: "medium",
    stem: "Incidence measures:",
    options: ["*New cases of a disease in a population over a period of time", "All existing cases at one point in time", "Deaths from all causes", "The number of hospital beds"],
    explanation: "Incidence counts new cases. Prevalence counts all existing cases at a point or period in time." }),
  single({ subject: "epidemiology", topic: "Study designs", difficulty: "medium",
    stem: "A study that follows exposed and unexposed groups over time to see who develops a disease is a:",
    options: ["*Cohort study", "Case-control study", "Cross-sectional study", "Case report"],
    explanation: "Cohort studies start with exposure and follow people forward to outcomes." }),
  short({ subject: "epidemiology", topic: "Measures of disease", difficulty: "hard",
    stem: "What term describes the total number of existing cases of a disease in a population at one point in time?",
    accepted: ["prevalence", "point prevalence"],
    explanation: "Point prevalence is the proportion of a population with the disease at a given time." }),

  // Primary Health Care
  single({ subject: "primary-health-care", topic: "Principles", difficulty: "easy",
    stem: "Which of these is a principle of primary health care?",
    options: ["*Community participation", "Reliance on expensive technology", "Care delivered only in hospitals", "Services only for those who can pay"],
    explanation: "Primary health care rests on equity, community participation, appropriate technology and working across sectors." }),
  trueFalse({ subject: "primary-health-care", topic: "Health services in Ghana", difficulty: "easy",
    stem: "Ghana's CHPS (Community-based Health Planning and Services) approach brings basic health services closer to communities.", answer: true,
    explanation: "CHPS places community health officers in zones to provide basic preventive and curative care close to where people live." }),
  single({ subject: "primary-health-care", topic: "Essential services", difficulty: "medium",
    stem: "Which of these is one of the essential elements of primary health care listed at Alma-Ata?",
    options: ["*Immunisation against the major infectious diseases", "Organ transplantation", "Cosmetic surgery", "Specialist cancer surgery"],
    explanation: "The elements include health education, food and nutrition, safe water and sanitation, maternal and child health, immunisation, endemic disease control, treatment of common conditions and essential medicines." }),

  // Palliative Care
  single({ subject: "palliative-care", topic: "Philosophy of care", difficulty: "easy",
    stem: "What is the main goal of palliative care?",
    options: ["*To improve quality of life for people with life-limiting illness and their families", "To cure the underlying disease", "To shorten life", "To replace all other treatment"],
    explanation: "Palliative care relieves pain and other symptoms and supports psychological, social and spiritual needs." }),
  trueFalse({ subject: "palliative-care", topic: "Philosophy of care", difficulty: "medium",
    stem: "Palliative care can start early in a serious illness, alongside treatments aimed at the disease.", answer: true,
    explanation: "Palliative care is not only for the last days of life. Early involvement can improve quality of life." }),
  single({ subject: "palliative-care", topic: "Pain assessment", difficulty: "medium",
    stem: "In a patient who can communicate, what is the most reliable indicator of pain?",
    options: ["*The patient's own report", "Their blood pressure", "Their facial expression alone", "How much medicine they have had"],
    explanation: "Pain is what the person says it is. Use validated tools, and observation scales for people who cannot report." }),

  // Health Promotion
  single({ subject: "health-promotion", topic: "Behaviour change models", difficulty: "medium",
    stem: "In the stages of change model, a person who plans to change within the next month is in which stage?",
    options: ["*Preparation", "Precontemplation", "Action", "Maintenance"],
    explanation: "Preparation means intending to act soon, usually within the next month, often with small steps already taken." }),
  single({ subject: "health-promotion", topic: "Ottawa Charter", difficulty: "medium",
    stem: "In which year was the Ottawa Charter for Health Promotion adopted?",
    options: ["*1986", "1978", "2000", "1948"],
    explanation: "The Ottawa Charter came from the first International Conference on Health Promotion in 1986." }),
  trueFalse({ subject: "health-promotion", topic: "Approaches", difficulty: "easy",
    stem: "Health promotion includes changing environments and policies, not only giving people information.", answer: true,
    explanation: "The Ottawa Charter includes healthy public policy and supportive environments as well as personal skills." }),

  // Medical Microbiology
  single({ subject: "medical-microbiology", topic: "Laboratory methods", difficulty: "medium",
    stem: "What colour do Gram-positive bacteria appear after Gram staining?",
    options: ["*Purple", "Pink or red", "Green", "They do not stain"],
    explanation: "Gram-positive bacteria keep the crystal violet stain in their thick cell wall. Gram-negative bacteria appear pink." }),
  single({ subject: "medical-microbiology", topic: "Specimen collection", difficulty: "medium",
    stem: "When should a specimen for culture ideally be collected?",
    options: ["*Before the first dose of antibiotics, where possible", "Three days after starting antibiotics", "Only after symptoms have gone", "At any time, as antibiotics do not affect results"],
    explanation: "Antibiotics can stop organisms growing in the laboratory, giving a falsely negative result. Do not delay urgent treatment to collect a sample." }),
  single({ subject: "medical-microbiology", topic: "Chain of infection", difficulty: "easy",
    stem: "Which action best breaks the 'mode of transmission' link in the chain of infection?",
    options: ["*Hand hygiene", "Prescribing antibiotics to all patients", "Keeping windows closed", "Wearing gloves for every task without changing them"],
    explanation: "Clean hands stop organisms moving between people and surfaces. Gloves used across tasks can spread infection." }),

  // Microbiology
  single({ subject: "microbiology", topic: "Types of microorganism", difficulty: "easy",
    stem: "What type of microorganism causes malaria?",
    options: ["*A protozoan (Plasmodium)", "A bacterium", "A virus", "A fungus"],
    explanation: "Malaria is caused by Plasmodium parasites, which are protozoa." }),
  trueFalse({ subject: "microbiology", topic: "Antimicrobials", difficulty: "easy",
    stem: "Antibiotics are effective against viral infections such as the common cold.", answer: false,
    explanation: "Antibiotics act on bacteria. Using them for viral infections adds side effects and drives resistance." }),
  single({ subject: "microbiology", topic: "Sterilisation", difficulty: "medium",
    stem: "Which method is commonly used to sterilise heat-resistant surgical instruments?",
    options: ["*Autoclaving (steam under pressure)", "Boiling for one minute", "Wiping with water", "Leaving them in sunlight"],
    explanation: "Autoclaves use pressurised steam at high temperature to kill microorganisms, including spores." }),

  // Biochemistry
  single({ subject: "biochemistry", topic: "Enzymes", difficulty: "medium",
    stem: "Enzymes speed up chemical reactions by:",
    options: ["*Lowering the activation energy", "Raising the body temperature", "Being used up in the reaction", "Changing the final products"],
    explanation: "Enzymes are catalysts: they lower the energy needed for a reaction and are not consumed." }),
  single({ subject: "biochemistry", topic: "Macromolecules", difficulty: "easy",
    stem: "Proteins are made of chains of:",
    options: ["*Amino acids", "Fatty acids", "Nucleotides", "Simple sugars"],
    explanation: "Amino acids join by peptide bonds to form proteins." }),
  trueFalse({ subject: "biochemistry", topic: "Acid-base balance", difficulty: "medium",
    stem: "An arterial blood pH below 7.35 indicates acidaemia.", answer: true,
    explanation: "The usual reference range is about 7.35 to 7.45. Below it is acidaemia; above it is alkalaemia." }),

  // Biostatistics
  single({ subject: "biostatistics", topic: "Descriptive statistics", difficulty: "easy",
    stem: "What is the median of 3, 7, 9, 12 and 20?",
    options: ["*9", "10.2", "7", "12"],
    explanation: "With the values in order, the median is the middle one: 9. The mean would be 51 ÷ 5 = 10.2." }),
  single({ subject: "biostatistics", topic: "Types of data", difficulty: "medium",
    stem: "Blood group (A, B, AB, O) is what type of data?",
    options: ["*Nominal", "Ordinal", "Interval", "Ratio"],
    explanation: "Blood groups are categories with no natural order, so they are nominal data." }),
  short({ subject: "biostatistics", topic: "Descriptive statistics", difficulty: "easy",
    stem: "What is the mode of 2, 4, 4, 5 and 7?",
    accepted: ["4", "four"],
    explanation: "The mode is the value that appears most often: 4." }),
  // Protocol revision questions (added December 2026). Figures come from the
  // sources cited in the matching lessons in lessons-protocols.ts; check them
  // against the current Ghana Standard Treatment Guidelines.
  single({ subject: "emergency-nursing", topic: "Anaphylaxis", difficulty: "medium",
    stem: "What is the first-line treatment for anaphylaxis in an adult?",
    options: ["*Intramuscular adrenaline 500 micrograms (0.5 mL of 1 mg/mL)", "Intravenous chlorphenamine", "Oral prednisolone", "Intravenous adrenaline 1 mg (10 mL of 1:10,000) as a push"],
    explanation: "Intramuscular adrenaline is first-line (Resuscitation Council UK 2021). Antihistamines and steroids do not replace it. Intravenous adrenaline boluses are for cardiac arrest, not for anaphylaxis with a pulse." }),
  single({ subject: "emergency-nursing", topic: "Anaphylaxis", difficulty: "medium",
    stem: "What intramuscular adrenaline dose does Resuscitation Council UK (2021) give for a child aged 6 to 12 years with anaphylaxis?",
    options: ["*300 micrograms (0.3 mL of 1 mg/mL)", "500 micrograms (0.5 mL of 1 mg/mL)", "150 micrograms (0.15 mL of 1 mg/mL)", "1 mg (1 mL of 1 mg/mL)"],
    explanation: "6 to 12 years: 300 micrograms IM. Over 12 years: 500 micrograms. 6 months to 6 years: 150 micrograms. Inject into the anterolateral thigh and repeat after 5 minutes if there is no improvement." }),
  trueFalse({ subject: "emergency-nursing", topic: "Anaphylaxis", difficulty: "easy",
    stem: "If anaphylaxis is not improving, intramuscular adrenaline can be repeated after 5 minutes.", answer: true,
    explanation: "Resuscitation Council UK (2021) advises repeating IM adrenaline after 5 minutes. No improvement after two doses means refractory anaphylaxis, which needs expert help." }),
  short({ subject: "emergency-nursing", topic: "Burns", difficulty: "hard",
    stem: "Using the Parkland formula (4 mL × kg × % burn), how many mL of fluid does a 70 kg adult with 30% burns need in the first 24 hours? Write the number only.",
    accepted: ["8400", "8,400", "8400 ml", "8400ml", "8,400 ml"],
    explanation: "4 × 70 × 30 = 8,400 mL in 24 hours. Half (4,200 mL) is given in the first 8 hours from the time of the burn, the rest over the next 16 hours, adjusted to urine output." }),
  single({ subject: "emergency-nursing", topic: "Burns", difficulty: "medium",
    stem: "Using the adult rule of nines, what percentage of body surface area is one whole leg?",
    options: ["*18%", "9%", "27%", "36%"],
    explanation: "Each leg is 18%, each arm 9%, the head and neck 9%, the front and back of the trunk 18% each, and the genital area 1%. In children, use a Lund and Browder chart." }),
  trueFalse({ subject: "emergency-nursing", topic: "Burns", difficulty: "medium",
    stem: "With the Parkland formula, the first half of the fluid is given over 8 hours counted from the patient's arrival at hospital.", answer: false,
    explanation: "The 8 hours count from the time of the burn. A patient who arrives 2 hours after the burn gets the first half over the remaining 6 hours." }),

  single({ subject: "midwifery", topic: "Eclampsia", difficulty: "medium",
    stem: "What is the loading dose of magnesium sulfate in both the Pritchard and Zuspan regimens?",
    options: ["*4 g IV over 5 to 20 minutes", "1 g IV over 1 minute", "10 g IV as a bolus", "2 g IM"],
    explanation: "Both regimens start with 4 g IV over 5 to 20 minutes. Pritchard adds 10 g IM (5 g into each buttock) and then 5 g IM every 4 hours; Zuspan continues with 1 g per hour IV." }),
  multiple({ subject: "midwifery", topic: "Eclampsia", difficulty: "hard",
    stem: "Before a maintenance dose of magnesium sulfate, which findings mean the dose should be withheld or delayed? Select all that apply.",
    options: ["*Respiratory rate below 16 per minute", "*Absent patellar reflexes", "*Urine output below 30 mL per hour over the preceding 4 hours", "Blood pressure of 150/100 mmHg"],
    explanation: "These are the checks in the WHO-based Helping Mothers Survive checklist (Jhpiego, 2017); some sources use a respiratory rate below 12. A raised blood pressure is treated with an antihypertensive; it is not a reason to withhold magnesium." }),
  single({ subject: "midwifery", topic: "Eclampsia", difficulty: "medium",
    stem: "What is the antidote for magnesium sulfate toxicity with respiratory depression?",
    options: ["*Calcium gluconate 1 g (10 mL of 10%) IV slowly", "Naloxone 400 micrograms IV", "Potassium chloride IV", "Sodium bicarbonate IV"],
    explanation: "Calcium gluconate reverses magnesium's effect. Support breathing with a bag-valve-mask while it is given." }),
  single({ subject: "midwifery", topic: "Postpartum haemorrhage", difficulty: "easy",
    stem: "Which uterotonic and dose does WHO recommend to prevent postpartum haemorrhage at every birth?",
    options: ["*Oxytocin 10 IU IM or IV", "Oxytocin 40 IU IV bolus", "Ergometrine 5 mg orally", "Misoprostol 1,000 micrograms rectally for every birth"],
    explanation: "WHO (2018) recommends oxytocin 10 IU IM or IV for all births. Heat-stable carbetocin is an alternative where oxytocin's quality can't be assured." }),
  single({ subject: "midwifery", topic: "Postpartum haemorrhage", difficulty: "medium",
    stem: "When should tranexamic acid be given for postpartum haemorrhage?",
    options: ["*1 g IV over 10 minutes, within 3 hours of the birth", "1 g orally once the bleeding has stopped", "Only when bleeding continues more than 6 hours after birth", "As a 10 g IV bolus"],
    explanation: "WHO (2017) recommends 1 g IV within 3 hours of birth, given over 10 minutes, with a second dose if bleeding continues after 30 minutes or restarts within 24 hours. It is not recommended after 3 hours." }),
  scenario({ subject: "midwifery", topic: "Postpartum haemorrhage", difficulty: "hard",
    scenario: "Forty minutes after a birth, a woman has lost 350 mL of blood measured with a calibrated drape. Her pulse is 115 beats per minute.",
    stem: "What should the midwife do?",
    options: ["*Start the first-response bundle now: uterine massage, oxytocic, tranexamic acid, IV fluids, examine the genital tract and escalate", "Wait until blood loss reaches 1,000 mL", "Give tranexamic acid only and recheck in an hour", "Encourage breastfeeding and review at the next routine check"],
    explanation: "WHO's 2025 PPH guideline acts at 300 mL with any abnormal vital sign. The bundle is started together, within 15 minutes of diagnosis." }),

  multiple({ subject: "paediatric-nursing", topic: "Malaria", difficulty: "medium",
    stem: "Which ACTs are named as first-line treatment for uncomplicated malaria in Ghana's national guideline? Select all that apply.",
    options: ["*Artesunate-amodiaquine", "*Artemether-lumefantrine", "*Dihydroartemisinin-piperaquine", "Chloroquine"],
    explanation: "Ghana's Guidelines for Case Management of Malaria (2014) select these three ACTs. Chloroquine is no longer used because of resistance." }),
  single({ subject: "paediatric-nursing", topic: "Malaria", difficulty: "medium",
    stem: "In Ghana's 2014 guideline, when are the first three doses of injectable artesunate given for severe malaria?",
    options: ["*On admission, then at 12 hours and 24 hours", "On admission, then at 6 hours and 12 hours", "Once a day for 7 days", "A single dose only"],
    explanation: "Artesunate is given at 0, 12 and 24 hours, then daily until oral treatment is possible, followed by a full 3-day ACT course. The dose is 2.4 mg/kg; WHO now recommends 3 mg/kg for children under 20 kg." }),
  trueFalse({ subject: "paediatric-nursing", topic: "Malaria", difficulty: "medium",
    stem: "WHO recommends a higher dose of injectable artesunate (3 mg/kg) for children weighing less than 20 kg.", answer: true,
    explanation: "WHO's malaria guidelines give 3 mg/kg per dose for children under 20 kg and 2.4 mg/kg for larger children and adults. Ghana's 2014 guideline used 2.4 mg/kg for everyone, so check the current national guideline." }),
  single({ subject: "paediatric-nursing", topic: "Diarrhoea", difficulty: "easy",
    stem: "What zinc dose is given to a child aged 2 years with diarrhoea?",
    options: ["*20 mg once a day for 10 to 14 days", "10 mg once a day for 3 days", "50 mg once only", "20 mg once a day until the diarrhoea stops"],
    explanation: "Children 6 months and older take 20 mg a day for 10 to 14 days; infants under 6 months take 10 mg (WHO/UNICEF 2004; Ghana STG 2017). The full course is given even after the diarrhoea stops." }),
  short({ subject: "paediatric-nursing", topic: "Diarrhoea", difficulty: "medium",
    stem: "Under Plan B (some dehydration), roughly how many mL of ORS does a 10 kg child need over 4 hours? Write the number only.",
    accepted: ["750", "750 ml", "750ml"],
    explanation: "Plan B is about 75 mL × weight in kg over 4 hours: 75 × 10 = 750 mL. Ghana's STG table gives 700 to 900 mL for 10 to under 12 kg. Reassess after 4 hours." }),

  single({ subject: "maternal-and-child-health", topic: "Immunisation", difficulty: "easy",
    stem: "Under Ghana's EPI schedule, which vaccines are given at birth?",
    options: ["*BCG, OPV0 and hepatitis B birth dose", "Measles-rubella and yellow fever", "Pentavalent 1 and PCV 1", "Malaria vaccine 1"],
    explanation: "At birth: BCG, OPV0 and hepatitis B. Pentavalent, PCV, rotavirus and OPV follow at 6, 10 and 14 weeks; measles-rubella 1 and yellow fever at 9 months (Ghana Health Service)." }),
  single({ subject: "maternal-and-child-health", topic: "Immunisation", difficulty: "medium",
    stem: "At what age is the first dose of measles-rubella vaccine given in Ghana's routine schedule?",
    options: ["*9 months", "6 weeks", "14 weeks", "5 years"],
    explanation: "Measles-rubella 1 is given at 9 months with yellow fever, and measles-rubella 2 at 18 months (Ghana Health Service). Check against the child health record book in use." }),

  single({ subject: "critical-care-nursing", topic: "Glasgow Coma Scale", difficulty: "easy",
    stem: "What is the lowest possible Glasgow Coma Scale score?",
    options: ["*3", "0", "1", "5"],
    explanation: "Each of the three parts scores at least 1, so the range is 3 to 15." }),
  scenario({ subject: "critical-care-nursing", topic: "Glasgow Coma Scale", difficulty: "medium",
    scenario: "A patient opens their eyes when spoken to, is confused, and moves a hand to remove your hand during supraorbital pressure.",
    stem: "What is the Glasgow Coma Scale score?",
    options: ["*E3 V4 M5 = 12", "E4 V5 M6 = 15", "E2 V3 M4 = 9", "E3 V4 M6 = 13"],
    explanation: "Eyes to sound = 3, confused = 4, localising to pressure = 5. Report the parts as well as the total." }),
  trueFalse({ subject: "critical-care-nursing", topic: "Glasgow Coma Scale", difficulty: "medium",
    stem: "A Glasgow Coma Scale score of 8 or less generally indicates coma, and the patient may not be able to protect their airway.", answer: true,
    explanation: "NICE (NG232, 2023) treats a GCS of 8 or less as coma needing immediate airway management in head injury." }),
];

export type SampleExamination = {
  key: string;
  title: string;
  description: string;
  subject: string | null;
  questionCount: number;
  timeLimitMinutes: number | null;
  difficulty: SampleDifficulty | null;
  passMark: number;
  isFree: boolean;
};

export const sampleExaminations: SampleExamination[] = [
  { key: "ap-practice", title: "Anatomy and physiology practice quiz", subject: AP, questionCount: 8, timeLimitMinutes: null, difficulty: null, passMark: 50, isFree: true,
    description: "Eight sample questions on cells, body systems and homeostasis. Untimed." },
  { key: "fn-timed", title: "Fundamentals of nursing timed practice", subject: FN, questionCount: 8, timeLimitMinutes: 10, difficulty: null, passMark: 50, isFree: true,
    description: "Eight sample questions in 10 minutes: the nursing process, infection prevention and safety." },
  { key: "ethics-quick", title: "Nursing ethics quick check", subject: ET, questionCount: 5, timeLimitMinutes: null, difficulty: null, passMark: 60, isFree: true,
    description: "Five sample questions on ethical principles, consent and confidentiality." },
  { key: "mixed-free", title: "Mixed practice paper (free questions)", subject: null, questionCount: 20, timeLimitMinutes: 25, difficulty: null, passMark: 50, isFree: true,
    description: "Twenty sample questions drawn from the free subjects, in 25 minutes." },
  { key: "ph-practice", title: "Pharmacology practice quiz", subject: PH, questionCount: 8, timeLimitMinutes: 12, difficulty: null, passMark: 50, isFree: false,
    description: "Eight sample questions on medicine safety, pharmacokinetics and drug classes, in 12 minutes." },
  { key: "mixed-all", title: "Mixed practice paper: all subjects", subject: null, questionCount: 40, timeLimitMinutes: 50, difficulty: null, passMark: 50, isFree: false,
    description: "Forty sample questions across all 30 subjects, in 50 minutes." },
];

const FREE_SUBJECTS = new Set([AP, FN, CH, ET, CS]);

/** Sample questions are free when their subject is free. */
export function isFreeSampleQuestion(q: SampleQuestion): boolean {
  return FREE_SUBJECTS.has(q.subject);
}
