export type AppRole = "student" | "educator" | "admin";

/** The signed-in person, as the server sees them. Only what pages need. */
export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  emailVerified: boolean;
  isDemo: boolean;
  programmeId: string | null;
  academicLevelId: string | null;
  institutionName: string;
  bio: string;
  dailyGoalMinutes: number;
  dailyCardGoal: number;
  notificationPrefs: Record<string, boolean>;
  plan: "free" | "pro" | "institution";
  /** True while the site gives everyone Student Pro access and sells nothing. */
  freeForEveryone: boolean;
};

/** Identity from the session before the profile is loaded. */
export type SessionIdentity = { id: string; email: string; emailVerified: boolean };
