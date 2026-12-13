export const NOTIFICATION_PREF_KEYS = [
  "new_lessons",
  "study_reminders",
  "exam_results",
  "announcements",
  "learning_goals",
  "revision_reminders",
] as const;

export type NotificationPrefKey = (typeof NOTIFICATION_PREF_KEYS)[number];

export const NOTIFICATION_PREF_LABELS: Record<NotificationPrefKey, { title: string; detail: string }> = {
  new_lessons: { title: "New lessons", detail: "When lessons are published in subjects you study." },
  study_reminders: { title: "Study reminders", detail: "Reminders for study tasks you have planned." },
  exam_results: { title: "Practice exam results", detail: "When a practice exam is marked." },
  announcements: { title: "Announcements", detail: "News from your educators and administrators." },
  learning_goals: { title: "Learning goals", detail: "Progress toward your daily study goal." },
  revision_reminders: { title: "Revision reminders", detail: "When flashcards are due for review." },
};
