import { seedId } from "./ids";

/**
 * Sample accounts that exist only in demo mode. Their passwords are public
 * (they are listed in the README) and they are never created in production.
 */
export const DEMO_ACCOUNTS = [
  {
    role: "student",
    roleLabel: "Student",
    email: "student.demo@example.com",
    password: "DemoStudent#2026",
    name: "Ama Mensah",
    description: "Level 200 student with demo study records",
  },
  {
    role: "educator",
    roleLabel: "Educator",
    email: "educator.demo@example.com",
    password: "DemoEducator#2026",
    name: "Kwame Boateng",
    description: "Teaches three sample subjects",
  },
  {
    role: "admin",
    roleLabel: "Administrator",
    email: "admin.demo@example.com",
    password: "DemoAdmin#2026",
    name: "Efua Owusu",
    description: "Manages content, people and settings",
  },
] as const;

export const demoUserId = (role: string) => seedId(`demo-user:${role}`);
