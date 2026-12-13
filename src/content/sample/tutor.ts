/**
 * SAMPLE AI tutor conversations, shown when no AI service is connected.
 * These were written for NurseAcademy as examples of what the tutor does.
 * They are labelled "Sample" wherever they appear and are never presented
 * as live answers. Check all clinical content against current references.
 */
import type { TutorMode } from "@/server/ai/types";

export type SampleTutorConversation = {
  id: string;
  mode: TutorMode;
  title: string;
  messages: { role: "user" | "assistant"; content: string }[];
};

export const sampleTutorConversations: SampleTutorConversation[] = [
  {
    id: "sample-simple",
    mode: "simple",
    title: "What does preload mean?",
    messages: [
      { role: "user", content: "What does preload mean in the heart? I keep getting confused." },
      {
        role: "assistant",
        content: `Preload is how much the heart muscle is stretched at the end of filling, just before it squeezes.

Think of a rubber band. The more you stretch it (up to a point), the harder it snaps back. The ventricle works the same way: more blood coming back to the heart stretches it more, and it pumps more strongly. This is called the Frank-Starling law.

What raises preload: more fluid in the circulation, such as an IV fluid bolus.
What lowers preload: losing fluid (bleeding, dehydration) or medicines such as diuretics.

So when a patient is dehydrated, preload is low, and the heart has less blood to pump out with each beat.`,
      },
    ],
  },
  {
    id: "sample-exam",
    mode: "exam",
    title: "Priority question: airway or pain?",
    messages: [
      {
        role: "user",
        content: "In exams, how do I choose the priority when one patient is in pain and another has noisy breathing?",
      },
      {
        role: "assistant",
        content: `Use the ABC order: Airway, Breathing, Circulation. A threat to the airway comes before almost everything else, including pain.

Noisy breathing (stridor, gurgling, snoring sounds) can mean the airway is partly blocked, so that patient is seen first. Pain matters and must be treated, but it is rarely the immediate threat to life.

Common trap: an option that sounds caring ("reassure the patient", "give analgesia") placed next to an airway action. Choose the airway action.

Practice question (practice only):
A patient after thyroid surgery says their neck feels tight and you hear stridor. What do you do first?
A. Give the prescribed analgesia
B. Call for urgent help and assess the airway
C. Document the finding
D. Reposition the pillow for comfort

Answer: B. Stridor after neck surgery can mean bleeding or swelling pressing on the airway, which is an emergency.`,
      },
    ],
  },
  {
    id: "sample-revision",
    mode: "revision",
    title: "Drip rate calculation",
    messages: [
      {
        role: "user",
        content: "Show me how to work out drops per minute for 1000 mL over 8 hours with a 20 drop/mL giving set.",
      },
      {
        role: "assistant",
        content: `Formula:
drops per minute = volume (mL) x drop factor (drops/mL) / time (minutes)

Step 1. Change the time to minutes: 8 hours x 60 = 480 minutes.
Step 2. Put the numbers in: 1000 mL x 20 drops/mL / 480 min.
Step 3. Multiply: 1000 x 20 = 20,000 drops.
Step 4. Divide: 20,000 / 480 = 41.7 drops per minute.
Step 5. Round to a whole drop: about 42 drops per minute.

Check: 1000 mL over 8 hours is 125 mL per hour. 125 mL x 20 drops = 2,500 drops per hour, and 2,500 / 60 is about 42. The answers match.

Memory aid: "Volume times drops, over minutes on the clock."

Always follow your local policy on rounding, and use an infusion pump where one is required.`,
      },
    ],
  },
];
