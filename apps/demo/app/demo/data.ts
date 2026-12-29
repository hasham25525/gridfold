/**
 * Made-up people for the demo: the staff list of a company that does not exist. Each name joins
 * a first name and a surname picked from two short lists, so nobody here is a real person.
 *
 * The rows come from a seeded generator, so the server and the browser build exactly the
 * same list and the page hydrates without a mismatch.
 */

export const STATUSES = ['Active', 'New starter', 'On leave', 'Leaving', 'Left'] as const;
export type Status = (typeof STATUSES)[number];

export const LEVELS = ['Junior', 'Mid', 'Senior', 'Lead'] as const;
export type Level = (typeof LEVELS)[number];

export interface Person {
  id: string;
  name: string;
  department: string;
  jobTitle: string;
  level: Level;
  country: string;
  city: string;
  /** A year, in US dollars. */
  salary: number;
  /** A percentage of the salary. */
  bonusPct: number;
  joined: string;
  reviewDate: string;
  status: Status;
  trainingPct: number;
  fullTime: boolean;
}

export interface Project {
  project: string;
  role: string;
  started: string;
  days: number;
}

const FIRST_NAMES = [
  'Maya', 'Liam', 'Sofia', 'Noah', 'Amara', 'Lucas', 'Yuki', 'Omar', 'Elena', 'Mateo',
  'Priya', 'Jonas', 'Zoe', 'Ravi', 'Hana', 'Felix', 'Ines', 'Tariq', 'Clara', 'Diego',
  'Aiko', 'Samuel', 'Leila', 'Oscar', 'Nadia', 'Hugo', 'Mei', 'Arjun', 'Freya', 'Kofi',
  'Greta', 'Marco', 'Anya', 'Theo', 'Sana', 'Emil', 'Rosa', 'Kenji', 'Layla', 'Pablo',
];

const SURNAMES = [
  'Lindqvist', 'Okafor', 'Tanaka', 'Moreau', 'Schmidt', 'Rossi', 'Haddad', 'Novak', 'Castillo', 'Berg',
  'Iyer', 'Dubois', 'Kowalski', 'Mensah', 'Yamamoto', 'Fischer', 'Romano', 'Rahman', 'Jansen', 'Vega',
  'Nakamura', 'Keller', 'Sato', 'Laurent', 'Ortiz', 'Hoffman', 'Bianchi', 'Nasser', 'de Vries', 'Petrov',
  'Andersson', 'Marino', 'Chowdhury', 'Weber', 'Suzuki', 'Girard', 'Santos', 'Eriksen', 'Fontaine', 'Molina',
];

const DEPARTMENTS: { name: string; titles: string[]; pay: [number, number] }[] = [
  { name: 'Engineering', titles: ['Software engineer', 'Test engineer', 'Data engineer', 'Systems engineer'], pay: [62_000, 98_000] },
  { name: 'Design', titles: ['Product designer', 'Researcher', 'Illustrator', 'Content designer'], pay: [52_000, 84_000] },
  { name: 'Sales', titles: ['Account manager', 'Sales adviser', 'Partner manager', 'Sales planner'], pay: [45_000, 82_000] },
  { name: 'Marketing', titles: ['Writer', 'Campaign manager', 'Events planner', 'Social media editor'], pay: [44_000, 76_000] },
  { name: 'Customer support', titles: ['Support adviser', 'Trainer', 'Community manager', 'Help centre editor'], pay: [36_000, 60_000] },
  { name: 'Finance', titles: ['Accountant', 'Analyst', 'Payroll officer', 'Auditor'], pay: [50_000, 88_000] },
  { name: 'People', titles: ['Recruiter', 'People partner', 'Office manager', 'Learning coach'], pay: [42_000, 74_000] },
];

/** How much more a level earns than the middle of its job's range. */
const LEVEL_PAY: Record<Level, number> = { Junior: 0.8, Mid: 1, Senior: 1.3, Lead: 1.6 };

const PLACES: { country: string; cities: string[] }[] = [
  { country: 'Germany', cities: ['Berlin', 'Munich', 'Hamburg'] },
  { country: 'France', cities: ['Paris', 'Lyon', 'Nantes'] },
  { country: 'Spain', cities: ['Madrid', 'Barcelona', 'Valencia'] },
  { country: 'United Kingdom', cities: ['London', 'Manchester', 'Edinburgh'] },
  { country: 'United States', cities: ['New York', 'Chicago', 'Austin'] },
  { country: 'Netherlands', cities: ['Amsterdam', 'Rotterdam', 'Utrecht'] },
  { country: 'Sweden', cities: ['Stockholm', 'Gothenburg', 'Uppsala'] },
  { country: 'Italy', cities: ['Milan', 'Rome', 'Turin'] },
  { country: 'Canada', cities: ['Toronto', 'Vancouver', 'Montreal'] },
  { country: 'Japan', cities: ['Tokyo', 'Osaka', 'Kyoto'] },
];

const PROJECTS = [
  'Website refresh', 'Mobile app', 'Customer survey', 'Office move', 'Welcome guide', 'Yearly report', 'Help centre',
  'Price review', 'Data clean-up', 'Spring campaign', 'Partner portal', 'Team away day', 'Newsletter', 'Booking system',
];
const ROLES = ['Lead', 'Contributor', 'Reviewer', 'Adviser'];

/** A small, fast, seedable random number generator (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = 86_400_000;
const FIRST_JOIN_DAY = Date.UTC(2012, 0, 2);
/** The day the demo treats as today, fixed so the data never shifts. */
const TODAY = Date.UTC(2026, 11, 28);
const YEAR_START = Date.UTC(2026, 0, 5);
const DAYS_OF_HIRING = Math.floor((TODAY - FIRST_JOIN_DAY) / DAY);

function isoDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

export function makePeople(count: number): Person[] {
  const random = seeded(20261228);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const people: Person[] = new Array(count);

  for (let i = 0; i < count; i++) {
    const department = pick(DEPARTMENTS);
    const place = pick(PLACES);
    const [low, high] = department.pay;

    const levelRoll = random();
    const level: Level = levelRoll < 0.3 ? 'Junior' : levelRoll < 0.7 ? 'Mid' : levelRoll < 0.92 ? 'Senior' : 'Lead';

    const joined = FIRST_JOIN_DAY + Math.floor(random() * DAYS_OF_HIRING) * DAY;
    const roll = random();
    let status: Status;
    if (roll < 0.04) status = 'Left';
    else if (TODAY - joined < 120 * DAY) status = 'New starter';
    else if (roll < 0.1) status = 'On leave';
    else if (roll < 0.13) status = 'Leaving';
    else status = 'Active';

    // Most people have finished their training; new starters are part of the way through.
    const trained = random();
    const trainingPct =
      status === 'New starter' ? Math.floor(trained * 70) : trained < 0.62 ? 100 : Math.floor(random() * 100);

    people[i] = {
      id: String(100_001 + i),
      name: `${pick(FIRST_NAMES)} ${pick(SURNAMES)}`,
      department: department.name,
      jobTitle: pick(department.titles),
      level,
      country: place.country,
      city: pick(place.cities),
      salary: Math.round(((low + random() * (high - low)) * LEVEL_PAY[level]) / 500) * 500,
      bonusPct: Math.floor(random() * 21),
      joined: isoDay(joined),
      reviewDate: isoDay(TODAY + (7 + Math.floor(random() * 358)) * DAY),
      status,
      trainingPct,
      fullTime: random() < 0.86,
    };
  }
  return people;
}

/** How many projects a person has this year: two to five. */
export function projectCount(person: Person): number {
  return 2 + Math.floor(seeded(Number(person.id))() * 4);
}

/** The projects a person worked on this year. The same person always gets the same ones. */
export function makeProjects(person: Person): Project[] {
  const random = seeded(Number(person.id));
  const count = 2 + Math.floor(random() * 4);
  const first = Math.floor(random() * PROJECTS.length);
  // A step of one to three keeps up to five picks from fourteen names apart.
  const step = 1 + Math.floor(random() * 3);
  const projects: Project[] = [];
  for (let i = 0; i < count; i++) {
    projects.push({
      project: PROJECTS[(first + i * step) % PROJECTS.length]!,
      role: ROLES[Math.floor(random() * ROLES.length)]!,
      started: isoDay(YEAR_START + Math.floor(random() * 330) * DAY),
      days: 5 + Math.floor(random() * 56),
    });
  }
  return projects;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2026-03-09' as '9 Mar 2026', without going through a time zone. */
export function formatDay(value: unknown): string {
  if (typeof value !== 'string' || value.length < 10) return '';
  const month = MONTHS[Number(value.slice(5, 7)) - 1];
  return month ? `${Number(value.slice(8, 10))} ${month} ${value.slice(0, 4)}` : value;
}

// A fixed locale, so the text is the same wherever the page is rendered.
const wholeNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** A count or an amount of whole dollars: 86500 as '86,500'. */
export function formatWhole(value: unknown): string {
  return typeof value === 'number' ? wholeNumber.format(value) : '';
}

export function formatPercent(value: unknown): string {
  return typeof value === 'number' ? `${wholeNumber.format(value)}%` : '';
}
