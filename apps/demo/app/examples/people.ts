/** Made-up people: the staff list of a company that does not exist. */
export interface Person {
  id: string;
  name: string;
  department: string;
  city: string;
  /** A year, in US dollars. */
  salary: number;
  /** As yyyy-mm-dd, which sorts and filters as a date. */
  joined: string;
  fullTime: boolean;
}

export const people: Person[] = [
  { id: 'p01', name: 'Ada Okafor', department: 'Engineering', city: 'Lagos', salary: 98000, joined: '2019-03-11', fullTime: true },
  { id: 'p02', name: 'Bram Visser', department: 'Design', city: 'Lisbon', salary: 72000, joined: '2021-08-02', fullTime: true },
  { id: 'p03', name: 'Chen Wei', department: 'Engineering', city: 'Osaka', salary: 104000, joined: '2017-01-23', fullTime: true },
  { id: 'p04', name: 'Dalia Haddad', department: 'Sales', city: 'Toronto', salary: 66000, joined: '2022-05-16', fullTime: false },
  { id: 'p05', name: 'Emeka Nwosu', department: 'Support', city: 'Lagos', salary: 54000, joined: '2023-02-06', fullTime: true },
  { id: 'p06', name: 'Freya Lind', department: 'Design', city: 'Berlin', salary: 79000, joined: '2020-10-19', fullTime: true },
  { id: 'p07', name: 'Goran Petrov', department: 'Engineering', city: 'Berlin', salary: 91000, joined: '2018-06-04', fullTime: true },
  { id: 'p08', name: 'Hana Sato', department: 'Sales', city: 'Osaka', salary: 70000, joined: '2021-11-29', fullTime: true },
  { id: 'p09', name: 'Ines Moreau', department: 'Support', city: 'Lisbon', salary: 51000, joined: '2024-01-15', fullTime: false },
  { id: 'p10', name: 'Jonas Berg', department: 'Engineering', city: 'Toronto', salary: 87000, joined: '2020-04-27', fullTime: true },
  { id: 'p11', name: 'Kirra Walsh', department: 'Sales', city: 'Toronto', salary: 75000, joined: '2019-09-09', fullTime: true },
  { id: 'p12', name: 'Leo Marino', department: 'Design', city: 'Lisbon', salary: 68000, joined: '2023-07-03', fullTime: false },
  { id: 'p13', name: 'Mina Park', department: 'Engineering', city: 'Osaka', salary: 112000, joined: '2016-12-05', fullTime: true },
  { id: 'p14', name: 'Noor Rahman', department: 'Support', city: 'Berlin', salary: 57000, joined: '2022-03-21', fullTime: true },
  { id: 'p15', name: 'Oskar Nyberg', department: 'Sales', city: 'Berlin', salary: 82000, joined: '2018-02-12', fullTime: true },
  { id: 'p16', name: 'Priya Nair', department: 'Engineering', city: 'Lagos', salary: 95000, joined: '2021-06-14', fullTime: true },
];

export const DEPARTMENTS = ['Design', 'Engineering', 'Sales', 'Support'];

// A fixed locale, so the server and the browser write the same text.
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** 98000 as '$98,000'. Group rows and totals can have no value, which is shown as nothing. */
export function dollars(value: unknown): string {
  return typeof value === 'number' ? `$${whole.format(value)}` : '';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2019-03-11' as '11 Mar 2019', without going through a time zone. */
export function day(value: unknown): string {
  if (typeof value !== 'string' || value.length < 10) return '';
  return `${Number(value.slice(8, 10))} ${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}`;
}
