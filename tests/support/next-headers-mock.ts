/** A stand-in for next/headers so server code can run in tests. */
export const cookieJar = new Map<string, string>();

export const cookiesMock = async () => ({
  get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name)! } : undefined),
  getAll: () => [...cookieJar].map(([name, value]) => ({ name, value })),
  set: (name: string, value: string) => void cookieJar.set(name, value),
  delete: (name: string) => void cookieJar.delete(name),
});

export const headersMock = async () => new Headers({ "x-forwarded-for": "203.0.113.7" });
