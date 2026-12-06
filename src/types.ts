export type PermissionSet = {
  email: boolean;
  calendar: boolean;
  notes: boolean;
};

export type Tuki = {
  id: string;
  kind: 'tuki';
  name: 'Tuki';
  userName: string;
  permissions: PermissionSet;
  notifications: boolean;
  createdAt: number;
};

export type Mut = {
  id: string;
  kind: 'mut';
  name: string;
  job: string;
  approver: string;
  rules: string[];
  createdAt: number;
};

export type Task = {
  id: string;
  tukiId: string;
  title: string;
  when?: string;
  done: boolean;
  createdAt: number;
};

export type Evidence = { label: string; detail: string };

export type Case = {
  id: string;
  mutId: string;
  title: string;
  summary: string;
  evidence: Evidence[];
  proposal: string;
  risk: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
  decidedAt?: number;
  aiText?: string;
  aiModel?: string;
};

export type AuditEvent = {
  id: string;
  at: number;
  actor: string;
  action: string;
  detail: string;
};

export type State = {
  tuki?: Tuki;
  muts: Mut[];
  activeMutId?: string;
  tasks: Task[];
  cases: Case[];
  audits: AuditEvent[];
  engineUrl: string;
  messages: MailMessage[];
  events: CalendarEvent[];
};


export type MailMessage = {
  id: string;
  from: string;
  subject: string;
  date: string;
  snippet: string;
  source: string;
};

export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  location: string;
  source: string;
};
