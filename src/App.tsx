import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { KEY, initial, load } from './store';
import type { CalendarEvent, Case, MailMessage, Mut, State, Task, Tuki } from './types';
import { runPayrollDemo } from './demo';
import './styles.css';

type Page = 'day' | 'company' | 'agents' | 'connectors' | 'how' | 'settings';

const uid = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

export default function App() {
  const [state, setState] = useState<State>(() => load());
  const [page, setPage] = useState<Page>('day');
  const [showTuki, setShowTuki] = useState(false);
  const [showMut, setShowMut] = useState(false);
  const [selectedCase, setSelectedCase] = useState<string | null>(null);
  const [providers, setProviders] = useState<Record<string, { configured: boolean; connected: boolean }>>({});

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)); }, [state]);

  useEffect(() => {
    fetch('/api/providers').then(r => r.ok ? r.json() : null).then(data => { if (data) setProviders(data); }).catch(() => {});
  }, []);

  useEffect(() => {
    const provider = new URLSearchParams(window.location.search).get('connected');
    if (!provider) return;
    void pullConnectors();
    window.history.replaceState({}, '', window.location.pathname);
  }, []);


  const activeMut = state.muts.find(mut => mut.id === state.activeMutId) ?? state.muts[0];
  const cases = useMemo(
    () => state.cases.filter(item => !activeMut || item.mutId === activeMut.id).sort((a, b) => b.createdAt - a.createdAt),
    [state.cases, activeMut],
  );
  const currentCase = cases.find(item => item.id === selectedCase) ?? cases[0];

  function createTuki(tuki: Tuki) {
    setState(prev => ({ ...prev, tuki }));
    setShowTuki(false);
    setPage('day');
  }

  function createMut(mut: Mut) {
    setState(prev => ({
      ...prev,
      muts: [mut, ...prev.muts],
      activeMutId: mut.id,
      audits: [{ id: uid('aud'), at: Date.now(), actor: mut.approver, action: 'Mut creado', detail: mut.name }, ...prev.audits],
    }));
    setShowMut(false);
    setPage('company');
  }

  function addTask(title: string, when?: string) {
    if (!state.tuki || !title.trim()) return;
    const task: Task = { id: uid('task'), tukiId: state.tuki.id, title: title.trim(), when, done: false, createdAt: Date.now() };
    setState(prev => ({ ...prev, tasks: [task, ...prev.tasks] }));
  }

  function toggleTask(id: string) {
    setState(prev => ({ ...prev, tasks: prev.tasks.map(task => task.id === id ? { ...task, done: !task.done } : task) }));
  }

  function createCase(input: Omit<Case, 'id' | 'createdAt' | 'status' | 'mutId'>) {
    if (!activeMut) return;
    const created: Case = { ...input, id: uid('case'), mutId: activeMut.id, createdAt: Date.now(), status: 'pending' };
    setState(prev => ({
      ...prev,
      cases: [created, ...prev.cases],
      audits: [{ id: uid('aud'), at: Date.now(), actor: activeMut.name, action: 'Caso preparado', detail: created.title }, ...prev.audits],
    }));
    setSelectedCase(created.id);
  }

  async function pullConnectors() {
    const [mailResponse, calendarResponse] = await Promise.all([
      fetch('/api/mail').catch(() => null),
      fetch('/api/calendar').catch(() => null),
    ]);
    if (mailResponse?.ok) {
      const data = await mailResponse.json();
      if (Array.isArray(data.messages)) importMessages(data.messages);
    }
    if (calendarResponse?.ok) {
      const data = await calendarResponse.json();
      if (Array.isArray(data.events)) importEvents(data.events);
    }
  }

  async function runDemo() {
    const response = await fetch('/demo/nomina.csv');
    if (!response.ok) return;
    const result = runPayrollDemo(await response.text());
    const mut: Mut = activeMut ?? {
      id: uid('mut'),
      kind: 'mut',
      name: 'Cierre de nómina (demo)',
      job: 'Revisar el cierre mensual y preparar incidencias para RRHH.',
      approver: 'Marta Ruiz · RRHH',
      rules: result.rules,
      createdAt: Date.now(),
    };
    const created: Case = {
      id: uid('case'), mutId: mut.id, title: result.title, summary: result.summary, evidence: result.evidence,
      proposal: result.proposal, risk: result.risk, amount: result.amount, status: 'pending', createdAt: Date.now(),
    };
    setState(prev => ({
      ...prev,
      muts: activeMut ? prev.muts : [mut, ...prev.muts],
      activeMutId: mut.id,
      cases: [created, ...prev.cases],
      audits: [{ id: uid('aud'), at: Date.now(), actor: mut.name, action: 'Demo de nómina ejecutada', detail: `${result.rows} filas · ${result.evidence.length} incidencias` }, ...prev.audits],
    }));
    setSelectedCase(created.id);
    setPage('company');
  }

  function importMessages(items: MailMessage[]) {
    setState(prev => { const seen = new Set(prev.messages.map(m => m.id)); const fresh = items.filter(m => !seen.has(m.id)); return { ...prev, messages: [...fresh, ...prev.messages], audits: [{ id: uid('aud'), at: Date.now(), actor: 'Tuki', action: 'Correo importado', detail: `${fresh.length} mensajes` }, ...prev.audits] }; });
  }

  function importEvents(items: CalendarEvent[]) {
    setState(prev => { const seen = new Set(prev.events.map(e => e.id)); const fresh = items.filter(e => !seen.has(e.id)); return { ...prev, events: [...fresh, ...prev.events], audits: [{ id: uid('aud'), at: Date.now(), actor: 'Tuki', action: 'Calendario importado', detail: `${fresh.length} eventos` }, ...prev.audits] }; });
  }

  async function draftCase(id: string) {
    const item = state.cases.find(entry => entry.id === id);
    if (!item) throw new Error('Caso no encontrado.');
    const response = await fetch('/api/draft', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ case: item }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Modelo local no disponible.');
    setState(prev => ({ ...prev, cases: prev.cases.map(entry => entry.id === id ? { ...entry, aiText: data.text, aiModel: data.model } : entry) }));
  }

  function decide(id: string, status: 'approved' | 'rejected') {
    setState(prev => ({
      ...prev,
      cases: prev.cases.map(item => item.id === id ? { ...item, status, decidedAt: Date.now() } : item),
      audits: [{ id: uid('aud'), at: Date.now(), actor: activeMut?.approver ?? 'Humano', action: status === 'approved' ? 'Aprobado' : 'Rechazado', detail: prev.cases.find(item => item.id === id)?.title ?? '' }, ...prev.audits],
    }));
  }

  if (!state.tuki && !state.muts.length && !showTuki && !showMut) {
    return <Welcome onTuki={() => setShowTuki(true)} onMut={() => setShowMut(true)} />;
  }
  if (showTuki) return <TukiWizard onDone={createTuki} onCancel={() => setShowTuki(false)} />;
  if (showMut) return <MutWizard onDone={createMut} onCancel={() => setShowMut(false)} />;

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand"><span className="brand-mark"><i /></span><span className="brand-word">muta<span>.</span></span></div>
        <button className="create-tuki" type="button" onClick={() => setShowTuki(true)}><span>＋</span> Crea tu Tuki</button>
        <nav>
          <button type="button" data-active={page === 'day'} onClick={() => setPage('day')}>Mi día</button>
          <button type="button" data-active={page === 'company'} onClick={() => setPage('company')}>Muta empresa</button>
          <button type="button" data-active={page === 'agents'} onClick={() => setPage('agents')}>Agentes <b>{state.muts.length + (state.tuki ? 1 : 0)}</b></button>
          <button type="button" data-active={page === 'connectors'} onClick={() => setPage('connectors')}>Conectores</button>
          <button type="button" data-active={page === 'settings'} onClick={() => setPage('settings')}>Ajustes</button>
        </nav>
        <div className="rail-foot"><i className="dot" /><span>Local · sin telemetría</span><small>v1.0</small></div>
      </aside>

      <main className="main">
        <header className="topbar">
          <span className="crumb">Muta <b>/</b> {page === 'day' ? 'Mi día' : page === 'company' ? 'Muta empresa' : page === 'agents' ? 'Agentes' : page === 'connectors' ? 'Conectores' : page === 'how' ? 'Cómo se construyó' : 'Ajustes'}</span>
          <span className="top-right">{page === 'day' || page === 'connectors' ? <>{state.tuki?.name ?? 'Tuki'} <i className="human">local</i></> : <>{activeMut?.approver ?? 'Sin Mut'} <i className="human">humano</i></>}</span>
        </header>

        {page === 'day' && <DayPage state={state} onAddTask={addTask} onToggleTask={toggleTask} onCreateTuki={() => setShowTuki(true)} />}
        {page === 'how' && <HowBuiltPage onBack={() => setPage('company')} />}
        {page === 'company' && (
          <CompanyPage
            state={state}
            activeMut={activeMut}
            cases={cases}
            currentCase={currentCase}
            onSelect={setSelectedCase}
            onCreateMut={() => setShowMut(true)}
            onSelectMut={activeMutId => setState(prev => ({ ...prev, activeMutId }))}
            onCreateCase={createCase}
            onDecide={decide}
            onRunDemo={runDemo}
            onHow={() => setPage('how')}
            onDraft={draftCase}
          />
        )}
        {page === 'agents' && <AgentsPage state={state} onTuki={() => setShowTuki(true)} onMut={() => setShowMut(true)} />}
        {page === 'connectors' && <ConnectorsPage state={state} onMail={importMessages} onCalendar={importEvents} providers={providers} onPull={pullConnectors} />}
        {page === 'settings' && <SettingsPage state={state} setState={setState} />}
      </main>
    </div>
  );
}

function Welcome({ onTuki, onMut }: { onTuki: () => void; onMut: () => void }) {
  return (
    <div className="welcome">
      <div className="welcome-top"><span className="brand-word">muta<span>.</span></span><span className="mono">v1.0 · local</span></div>
      <div className="welcome-body">
        <div>
          <p className="kicker">La webapp de agentes</p>
          <h1>Elige con quién<br/>empezar.</h1>
          <p className="lede">Muta es la casa. Dentro viven dos agentes: Tuki, para ti; Mut, para la empresa.</p>
        </div>
        <div className="welcome-cards">
          <button className="welcome-card tuki" type="button" onClick={onTuki}>
            <img src="/tuki.png" alt="Tuki" />
            <span><b>Tuki</b><small>Tu asistente personal. Tu día, tus canales, tus ideas.</small></span>
            <i>Crear Tuki →</i>
          </button>
          <button className="welcome-card" type="button" onClick={onMut}>
            <img className="mut-photo" src="/mut.png" alt="Mut" />
            <span><b>Mut</b><small>El agente de empresa. Casos, evidencia y aprobación.</small></span>
            <i>Crear Mut →</i>
          </button>
        </div>
      </div>
      <div className="welcome-foot"><span>Muta no es un chat. Es una webapp con agentes.</span><span>Tuki no ve datos de empresa.</span></div>
    </div>
  );
}

function TukiWizard({ onDone, onCancel }: { onDone: (tuki: Tuki) => void; onCancel: () => void }) {
  const [userName, setUserName] = useState('Ana');
  const [email, setEmail] = useState(true);
  const [calendar, setCalendar] = useState(true);
  const [notes, setNotes] = useState(true);
  const [notifications, setNotifications] = useState(true);

  function submit(event: FormEvent) {
    event.preventDefault();
    const tuki: Tuki = { id: uid('tuki'), kind: 'tuki', name: 'Tuki', userName: userName.trim() || 'Ana', permissions: { email, calendar, notes }, notifications, createdAt: Date.now() };
    if (notifications && 'Notification' in window) void Notification.requestPermission();
    onDone(tuki);
  }

  return (
    <div className="wizard">
      <div className="wizard-head"><span className="brand-word">muta<span>.</span></span><button type="button" onClick={onCancel}>Cerrar</button></div>
      <div className="wizard-grid">
        <div>
          <p className="kicker">Agente personal</p>
          <h1>Crea tu Tuki.</h1>
          <p className="lede">Tuki vive dentro de Muta, conoce tu día y te pide permiso antes de actuar.</p>
          <form onSubmit={submit}>
            <label className="field">¿Cómo te llamas?<input value={userName} onChange={event => setUserName(event.target.value)} /></label>
            <div className="label">Qué puede leer</div>
            <div className="checks">
              <label><input type="checkbox" checked={notes} onChange={event => setNotes(event.target.checked)} /><span><b>Notas y agenda</b><small>P0</small></span></label>
              <label><input type="checkbox" checked={email} onChange={event => setEmail(event.target.checked)} /><span><b>Correo</b><small>P2 · lectura</small></span></label>
              <label><input type="checkbox" checked={calendar} onChange={event => setCalendar(event.target.checked)} /><span><b>Calendario</b><small>P2 · lectura</small></span></label>
            </div>
            <label className="check-wide"><input type="checkbox" checked={notifications} onChange={event => setNotifications(event.target.checked)} /><span><b>Notificaciones</b><small>Solo en este dispositivo. Silencio 22:00–08:00.</small></span></label>
            <button className="primary" type="submit">Crear mi Tuki</button>
            <p className="fine">Tuki no ve datos de empresa y no envía nada sin tu OK.</p>
          </form>
        </div>
        <div className="wizard-art"><img src="/tuki.png" alt="Tuki" /><span>Tuki · apoyo personal</span></div>
      </div>
    </div>
  );
}

function MutWizard({ onDone, onCancel }: { onDone: (mut: Mut) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [job, setJob] = useState('Revisar el cierre mensual y preparar las incidencias para RRHH.');
  const [approver, setApprover] = useState('');
  const [rules, setRules] = useState('No modificar nada sin aprobación.\nSi falta un dato, marcar la incidencia.');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !approver.trim()) return;
    onDone({ id: uid('mut'), kind: 'mut', name: name.trim(), job: job.trim(), approver: approver.trim(), rules: rules.split('\n').map(item => item.trim()).filter(Boolean), createdAt: Date.now() });
  }

  return (
    <div className="wizard">
      <div className="wizard-head"><span className="brand-word">muta<span>.</span></span><button type="button" onClick={onCancel}>Cerrar</button></div>
      <div className="wizard-grid">
        <div>
          <p className="kicker">Agente de empresa</p>
          <h1>Crea tu Mut.</h1>
          <p className="lede">Un Mut es un agente con un encargo, reglas y un aprobador. Sin Mut no hay casos.</p>
          <form onSubmit={submit}>
            <label className="field">Nombre<input value={name} onChange={event => setName(event.target.value)} placeholder="Cierre de nómina" required /></label>
            <label className="field">Encargo<textarea rows={3} value={job} onChange={event => setJob(event.target.value)} /></label>
            <label className="field">Aprueba<input value={approver} onChange={event => setApprover(event.target.value)} placeholder="Marta Ruiz · RRHH" required /></label>
            <label className="field">Reglas, una por línea<textarea rows={4} value={rules} onChange={event => setRules(event.target.value)} /></label>
            <button className="primary" type="submit">Crear mi Mut</button>
            <p className="fine">El Mut no ejecuta nada sin el OK de su aprobador.</p>
          </form>
        </div>
        <div className="mut-art"><img src="/mut.png" alt="Mut" /><p>Mut trabaja para la empresa.</p></div>
      </div>
    </div>
  );
}

function DayPage({ state, onAddTask, onToggleTask, onCreateTuki }: { state: State; onAddTask: (title: string, when?: string) => void; onToggleTask: (id: string) => void; onCreateTuki: () => void }) {
  const [text, setText] = useState('');
  const [notice, setNotice] = useState('');
  const tuki = state.tuki;
  const open = state.tasks.filter(task => !task.done);

  if (!tuki) {
    return <section className="page"><div className="empty"><h1>No tienes Tuki.</h1><p>Crea tu agente personal para empezar.</p><button className="primary" onClick={onCreateTuki}>Crea tu Tuki</button></div></section>;
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    const when = text.match(/a las\s+(\d{1,2}:\d{2})/i)?.[1];
    onAddTask(text.replace(/a las\s+\d{1,2}:\d{2}/i, '').replace(/recu[eé]rdame\s+/i, '').trim(), when);
    setText('');
    setNotice('Añadido a tu día. No se ha enviado nada.');
  }

  async function testNotification() {
    if (!('Notification' in window)) { setNotice('Este navegador no permite notificaciones.'); return; }
    let permission = Notification.permission;
    if (permission === 'default') permission = await Notification.requestPermission();
    if (permission === 'granted') { new Notification('Tuki', { body: 'Aviso de prueba. Solo en tu dispositivo.' }); setNotice('Aviso enviado al sistema.'); }
    else setNotice('Notificaciones bloqueadas por el navegador.');
  }

  return (
    <section className="page">
      <header className="day-hero">
        <div><p className="kicker">Tu espacio personal</p><h1>Buenos días, {tuki.userName}.</h1><p className="lede">Tuki ha ordenado tu día. Nada se ha enviado.</p><div className="pills"><span>Solo local</span><span>{open.length} {open.length === 1 ? 'tarea abierta' : 'tareas abiertas'}</span><span>Empresa: sin acceso</span></div></div>
        <div className="day-art"><img src="/tuki.png" alt="Tuki" /><span>Tuki · contigo</span></div>
      </header>
      <div className="day-grid">
        <div>
          {(state.events.length > 0 || state.messages.length > 0) && (
            <div className="digest">
              <div><h3>Agenda importada</h3>{state.events.slice(0, 3).map(event => <div className="digest-row" key={event.id}><b>{event.start ? new Date(event.start).toLocaleString('es-ES', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}</b><span>{event.title}</span></div>)}</div>
              <div><h3>Correo importante</h3>{state.messages.slice(0, 3).map(message => <div className="digest-row" key={message.id}><b>{message.from}</b><span>{message.subject}</span></div>)}</div>
            </div>
          )}
          <div className="section-line"><h2>Hoy importa</h2><span>{open.length} pendientes</span></div>
          <div className="tasks">
            {!state.tasks.length && <div className="empty-inline"><b>Tu día está vacío.</b><p>Pídele algo a Tuki o añade una tarea.</p></div>}
            {state.tasks.map(task => (
              <div className={`task ${task.done ? 'done' : ''}`} key={task.id}>
                <button className={`check ${task.done ? 'on' : ''}`} type="button" onClick={() => onToggleTask(task.id)}>{task.done ? '✓' : ''}</button>
                <div><b>{task.title}</b>{task.when && <span>{task.when}</span>}</div>
                <span className="tag">Personal</span>
              </div>
            ))}
          </div>
          <form className="ask" onSubmit={add}>
            <label>Pídele algo a Tuki</label>
            <div><input value={text} onChange={event => setText(event.target.value)} placeholder="Ej.: recuérdame llamar a Luis a las 16:00" /><button className="send" type="submit">↑</button></div>
            <small>Tuki lo añade a tu día; no ejecuta fuera de tus permisos.</small>
          </form>
          {notice && <div className="notice">{notice}</div>}
        </div>
        <aside className="side">
          <div className="card">
            <h3>Tuki <span className="pill">local</span></h3>
            <p className="fine">Asistente personal · {tuki.userName}</p>
            <div className="perm"><span>Notas y agenda</span><b>{tuki.permissions.notes ? 'P0' : '—'}</b></div>
            <div className="perm"><span>Correo</span><b>{tuki.permissions.email ? 'P2 · lectura' : '—'}</b></div>
            <div className="perm"><span>Calendario</span><b>{tuki.permissions.calendar ? 'P2 · lectura' : '—'}</b></div>
            <div className="perm"><span>Empresa</span><b>Sin acceso</b></div>
          </div>
          <div className="card">
            <h3>Notificaciones</h3>
            <div className="perm"><span>Silencio</span><b>22:00–08:00</b></div>
            <div className="perm"><span>Resumen</span><b>08:15</b></div>
            <button className="primary small" type="button" onClick={testNotification}>Probar aviso</button>
          </div>
        </aside>
      </div>
    </section>
  );
}

function CompanyPage({ state, activeMut, cases, currentCase, onSelect, onCreateMut, onSelectMut, onCreateCase, onDecide, onRunDemo, onHow, onDraft }: {
  state: State;
  activeMut?: Mut;
  cases: Case[];
  currentCase?: Case;
  onSelect: (id: string) => void;
  onCreateMut: () => void;
  onSelectMut: (id: string) => void;
  onCreateCase: (input: Omit<Case, 'id' | 'createdAt' | 'status' | 'mutId'>) => void;
  onDecide: (id: string, status: 'approved' | 'rejected') => void;
  onRunDemo: () => void;
  onHow: () => void;
  onDraft: (id: string) => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [form, setForm] = useState({ title: '', summary: '', proposal: '', risk: '', amount: '', evidence: '' });

  async function generateDraft() {
    if (!currentCase) return;
    setDrafting(true);
    setDraftError('');
    try { await onDraft(currentCase.id); }
    catch (error) { setDraftError(error instanceof Error ? error.message : 'Modelo local no disponible.'); }
    finally { setDrafting(false); }
  }

  const demoPanel = (
    <div className="demo-panel">
      <div><p className="kicker">Demo del proceso</p><h2>Cierre de nómina · ejemplo</h2><p>CSV de ejemplo · reglas deterministas · evidencia trazable · aprobación humana.</p></div>
      <div className="demo-actions"><button className="primary" type="button" onClick={onRunDemo}>Ejecutar demo</button><button className="button" type="button" onClick={onHow}>Cómo se construyó</button></div>
    </div>
  );

  if (!activeMut) {
    return <section className="page">{demoPanel}<div className="empty"><h1>Crea tu primer Mut.</h1><p>Un Mut es un agente de empresa con encargo, reglas y aprobador. O prueba el proceso de nómina con datos de demostración.</p><div className="actions"><button className="primary" onClick={onCreateMut}>Crear Mut</button><button className="button" type="button" onClick={onRunDemo}>Probar demo</button></div></div></section>;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.title.trim()) return;
    onCreateCase({
      title: form.title.trim(),
      summary: form.summary.trim() || 'Sin resumen.',
      proposal: form.proposal.trim() || 'Revisar el caso.',
      risk: form.risk.trim() || 'Sin riesgo declarado.',
      amount: Number(form.amount) || 0,
      evidence: form.evidence.split('\n').map(line => line.trim()).filter(Boolean).map(line => ({ label: 'Evidencia', detail: line })),
    });
    setForm({ title: '', summary: '', proposal: '', risk: '', amount: '', evidence: '' });
    setShowForm(false);
  }

  return (
    <section className="page">
      <header className="page-head"><div><p className="kicker">Agentes de empresa</p><h1>Casos</h1><p>{activeMut.name} · {activeMut.approver}</p></div><div className="actions"><select value={activeMut.id} onChange={event => onSelectMut(event.target.value)}>{state.muts.map(mut => <option key={mut.id} value={mut.id}>{mut.name}</option>)}</select><button className="button" type="button" onClick={() => setShowForm(open => !open)}>Nuevo caso</button></div></header>

      {demoPanel}

      {showForm && <form className="case-form" onSubmit={submit}><label className="field">Título<input value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} required /></label><label className="field">Qué ha pasado<textarea rows={2} value={form.summary} onChange={event => setForm({ ...form, summary: event.target.value })} /></label><label className="field">Propuesta<textarea rows={2} value={form.proposal} onChange={event => setForm({ ...form, proposal: event.target.value })} /></label><div className="two"><label className="field">Riesgo<input value={form.risk} onChange={event => setForm({ ...form, risk: event.target.value })} /></label><label className="field">Importe<input type="number" value={form.amount} onChange={event => setForm({ ...form, amount: event.target.value })} /></label></div><label className="field">Evidencia, una por línea<textarea rows={3} value={form.evidence} onChange={event => setForm({ ...form, evidence: event.target.value })} /></label><button className="primary" type="submit">Preparar caso</button></form>}

      <div className="cases">
        <div className="queue">
          {cases.length ? cases.map(item => <button key={item.id} className="queue-item" data-active={currentCase?.id === item.id} type="button" onClick={() => onSelect(item.id)}><div><b>{item.title}</b><span className={`status ${item.status}`}>{item.status === 'pending' ? 'Pendiente' : item.status === 'approved' ? 'Aprobado' : 'Rechazado'}</span></div><p>{item.summary}</p><small>{item.amount.toFixed(2).replace('.', ',')} € · {item.evidence.length} evidencias</small></button>) : <p className="fine">Sin casos. Crea el primero.</p>}
        </div>
        {currentCase && <article className="case-detail"><p className="kicker">Caso preparado</p><h2>{currentCase.title}</h2><div className="case-meta"><span className={`status ${currentCase.status}`}>{currentCase.status === 'pending' ? 'Pendiente' : currentCase.status === 'approved' ? 'Aprobado' : 'Rechazado'}</span><b>{currentCase.amount.toFixed(2).replace('.', ',')} €</b></div><h3>Qué pasó</h3><p>{currentCase.summary}</p><h3>Evidencia</h3>{currentCase.evidence.map((item, index) => <div className="evidence" key={index}><b>{item.label}</b><span>{item.detail}</span></div>)}<h3>Propuesta</h3><p className="proposal">{currentCase.proposal}</p><h3>Explicación de Mut</h3>{currentCase.aiText ? <div className="ai-block"><span>{currentCase.aiModel || 'Modelo local'}</span><p>{currentCase.aiText}</p></div> : <div className="ai-generate"><button className="button" type="button" onClick={generateDraft} disabled={drafting}>{drafting ? 'Redactando con el modelo local…' : 'Redactar explicación con modelo local'}</button>{draftError && <p className="fine error-text">{draftError}</p>}</div>}<h3>Riesgo</h3><p className="fine">{currentCase.risk}</p>{currentCase.status === 'pending' ? <div className="actions"><button className="primary" type="button" onClick={() => onDecide(currentCase.id, 'approved')}>Aprobar</button><button className="button" type="button" onClick={() => onDecide(currentCase.id, 'rejected')}>Rechazar</button></div> : <p className="fine">Decidido.</p>}</article>}
      </div>
    </section>
  );
}

function AgentsPage({ state, onTuki, onMut }: { state: State; onTuki: () => void; onMut: () => void }) {
  return <section className="page"><header className="page-head"><div><p className="kicker">Dentro de Muta</p><h1>Agentes</h1><p>Tuki es personal; los Muts son de empresa.</p></div></header><div className="agent-grid"><div className="card"><img className="agent-photo" src="/tuki.png" alt="Tuki" /><h3>Tuki</h3>{state.tuki ? <p>{state.tuki.name} · {state.tuki.userName}<br/><span className="fine">Personal · local</span></p> : <p className="fine">No creado.</p>}<button className="button" type="button" onClick={onTuki}>{state.tuki ? 'Recrear Tuki' : 'Crear Tuki'}</button></div>{state.muts.map(mut => <div className="card" key={mut.id}><img className="agent-photo" src="/mut-face.png" alt="Mut" /><h3>{mut.name}</h3><p className="fine">{mut.approver}<br/>{mut.job}</p></div>)}<button className="card add" type="button" onClick={onMut}>＋ Crear Mut</button></div></section>;
}



function decodeWords(value: string): string {
  return value.replace(/=\?UTF-8\?B\?([^?]*)\?=/gi, (_all, b64) => {
    try { return decodeURIComponent(escape(atob(b64))); } catch { return _all; }
  }).replace(/=\?UTF-8\?Q\?([^?]*)\?=/gi, (_all, q) => {
    try { return decodeURIComponent(q.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, '%$1')); } catch { return _all; }
  });
}

function stripHtml(value: string): string {
  return value.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}

function parseEml(text: string, source: string): MailMessage {
  const normalized = text.replace(/\r\n/g, '\n');
  const cut = normalized.indexOf('\n\n');
  const head = cut >= 0 ? normalized.slice(0, cut) : normalized;
  let body = cut >= 0 ? normalized.slice(cut + 2) : '';
  const header = (name: string) => {
    const match = head.match(new RegExp(`^${name}:\\s*(.+)$`, 'im'));
    return match ? decodeWords(match[1].trim()) : '';
  };
  if (/content-transfer-encoding:\s*base64/i.test(head)) {
    try { body = atob(body.replace(/\s/g, '')); } catch { /* keep raw */ }
  }
  return {
    id: uid('mail'),
    from: header('From') || 'Sin remitente',
    subject: header('Subject') || '(sin asunto)',
    date: header('Date') || new Date().toISOString(),
    snippet: stripHtml(body).slice(0, 180) || '(sin cuerpo)',
    source,
  };
}

function parseIcs(text: string, source: string): CalendarEvent[] {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const events: CalendarEvent[] = [];
  let current: { title: string; start: string; end: string; location: string } | null = null;
  const toIso = (raw: string) => {
    const match = raw.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
    if (!match) return new Date().toISOString();
    const [, y, m, d, hh, mm, ss, z] = match;
    const args = [Number(y), Number(m) - 1, Number(d), Number(hh ?? 0), Number(mm ?? 0), Number(ss ?? 0)] as const;
    return z ? new Date(Date.UTC(...args)).toISOString() : new Date(...args).toISOString();
  };
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') current = { title: '(sin título)', start: '', end: '', location: '' };
    else if (line === 'END:VEVENT' && current) { events.push({ id: uid('evt'), title: current.title, start: current.start || new Date().toISOString(), end: current.end || current.start, location: current.location, source }); current = null; }
    else if (current) {
      const [key, ...rest] = line.split(':');
      const value = rest.join(':');
      if (key === 'SUMMARY') current.title = value;
      if (key.startsWith('DTSTART')) current.start = toIso(value);
      if (key.startsWith('DTEND')) current.end = toIso(value);
      if (key === 'LOCATION') current.location = value;
    }
  }
  return events;
}

function ConnectorsPage({ state, onMail, onCalendar, providers, onPull }: {
  state: State;
  onMail: (items: MailMessage[]) => void;
  onCalendar: (items: CalendarEvent[]) => void;
  providers: Record<string, { configured: boolean; connected: boolean }>;
  onPull: () => Promise<void>;
}) {
  const mailRef = useRef<HTMLInputElement>(null);
  const calendarRef = useRef<HTMLInputElement>(null);
  const [appleId, setAppleId] = useState('');
  const [appPassword, setAppPassword] = useState('');
  const [icloudMessage, setIcloudMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const google = providers.google;
  const microsoft = providers.microsoft;
  const icloud = providers.icloud;

  async function readFile(file: File | undefined, kind: 'mail' | 'calendar') {
    if (!file) return;
    const text = await file.text();
    if (kind === 'mail') onMail([parseEml(text, file.name)]);
    else onCalendar(parseIcs(text, file.name));
  }

  async function connectIcloud(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setIcloudMessage('');
    try {
      const response = await fetch('/api/icloud/connect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appleId, appPassword }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo conectar iCloud.');
      setAppPassword('');
      setIcloudMessage('iCloud conectado. Cargando correo y calendario…');
      await onPull();
      setIcloudMessage('iCloud conectado. Datos importados.');
    } catch (error) {
      setIcloudMessage(error instanceof Error ? error.message : 'No se pudo conectar iCloud.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page">
      <header className="page-head"><div><p className="kicker">Adaptadores de Tuki</p><h1>Conectores</h1><p>Correo y calendario reales. Cada conector tiene permisos y acciones limitadas.</p></div></header>
      <div className="connector-grid">
        <article className="connector">
          <div className="connector-head"><span className="conn-icon">✉</span><div><h3>Correo</h3><p>Gmail · Outlook · iCloud · .eml</p></div><span className={`pill ${state.messages.length ? 'on' : ''}`}>{state.messages.length ? `${state.messages.length} mensajes` : 'sin datos'}</span></div>
          <p className="fine">Resumen, prioridades y borradores. Solo lectura.</p>
          <div className="conn-actions">
            {google?.connected ? <button className="primary small" type="button" onClick={() => void onPull()}>Actualizar Gmail</button> : google?.configured ? <a className="primary small" href="/auth/google/start">Conectar Gmail</a> : <button className="button" type="button" disabled>Configurar Google</button>}
            {microsoft?.connected ? <button className="primary small" type="button" onClick={() => void onPull()}>Actualizar Outlook</button> : microsoft?.configured ? <a className="primary small" href="/auth/microsoft/start">Conectar Outlook</a> : <button className="button" type="button" disabled>Configurar Microsoft</button>}
            <button className="button" type="button" onClick={() => mailRef.current?.click()}>Importar .eml</button>
          </div>
          <input ref={mailRef} type="file" accept=".eml,message/rfc822" hidden onChange={event => void readFile(event.target.files?.[0], 'mail')} />
          {state.messages.slice(0, 3).map(message => <div className="conn-row" key={message.id}><b>{message.from}</b><span>{message.subject}</span></div>)}
          <p className="fine">{google?.configured || microsoft?.configured ? 'OAuth configurado. Si falla, revisa la redirect URI.' : 'OAuth sin configurar: faltan Client ID/Secret en .env. El .eml funciona hoy.'}</p>
        </article>

        <article className="connector">
          <div className="connector-head"><span className="conn-icon">▦</span><div><h3>Calendario</h3><p>Google Calendar · Outlook · iCloud · .ics</p></div><span className={`pill ${state.events.length ? 'on' : ''}`}>{state.events.length ? `${state.events.length} eventos` : 'sin datos'}</span></div>
          <p className="fine">Agenda, conflictos y huecos. Solo lectura.</p>
          <div className="conn-actions">
            {google?.connected ? <button className="primary small" type="button" onClick={() => void onPull()}>Actualizar Google</button> : <button className="button" type="button" disabled>Google Calendar</button>}
            {microsoft?.connected ? <button className="primary small" type="button" onClick={() => void onPull()}>Actualizar Outlook</button> : <button className="button" type="button" disabled>Outlook Calendar</button>}
            <button className="button" type="button" onClick={() => calendarRef.current?.click()}>Importar .ics</button>
          </div>
          <input ref={calendarRef} type="file" accept=".ics,text/calendar" hidden onChange={event => void readFile(event.target.files?.[0], 'calendar')} />
          {state.events.slice(0, 3).map(event => <div className="conn-row" key={event.id}><b>{new Date(event.start).toLocaleDateString('es-ES')}</b><span>{event.title}</span></div>)}
        </article>

        <article className="connector">
          <div className="connector-head"><span className="conn-icon">☁</span><div><h3>iCloud</h3><p>IMAP · CalDAV · contraseña de aplicación</p></div><span className={`pill ${icloud?.connected ? 'on' : ''}`}>{icloud?.connected ? 'conectado' : 'sin conectar'}</span></div>
          <p className="fine">Apple no usa OAuth: requiere 2FA y una contraseña de aplicación. No se guarda en el navegador.</p>
          {!icloud?.connected && <form className="icloud-form" onSubmit={connectIcloud}>
            <input value={appleId} onChange={event => setAppleId(event.target.value)} placeholder="Apple ID" autoComplete="username" required />
            <input value={appPassword} onChange={event => setAppPassword(event.target.value)} placeholder="Contraseña de aplicación" type="password" autoComplete="current-password" required />
            <button className="primary small" type="submit" disabled={busy}>{busy ? 'Conectando…' : 'Conectar iCloud'}</button>
          </form>}
          {icloud?.connected && <div className="conn-actions"><button className="primary small" type="button" onClick={() => void onPull()}>Actualizar iCloud</button></div>}
          {icloudMessage && <p className="conn-message">{icloudMessage}</p>}
        </article>

        <article className="connector soon"><div className="connector-head"><span className="conn-icon">◎</span><div><h3>WhatsApp</h3><p>Cloud API oficial</p></div><span className="pill">próximo</span></div><p className="fine">Resumen de grupos y borradores. Nada de WhatsApp Web ni envío masivo.</p></article>
        <article className="connector soon"><div className="connector-head"><span className="conn-icon">◌</span><div><h3>Voz</h3><p>Llamarte con un resumen</p></div><span className="pill">próximo</span></div><p className="fine">Llamada al usuario, no a terceros. Requiere consentimiento y telefonía.</p></article>
      </div>
    </section>
  );
}

function HowBuiltPage({ onBack }: { onBack: () => void }) {
  const steps = [
    ['01', 'Fuente', 'CSV de nómina con horas, tarifa y complementos. En la demo está etiquetado como ejemplo.'],
    ['02', 'Reglas', 'Horas pagadas de menos, horas pagadas de más y complemento duplicado.'],
    ['03', 'Evidencia', 'Cada incidencia muestra empleado, dato, esperado, real y cálculo.'],
    ['04', 'Propuesta', 'Mut propone regularizar el importe; no toca la nómina.'],
    ['05', 'Aprobación', 'Una persona de RRHH aprueba o rechaza. Queda registrado.'],
    ['06', 'Auditoría', 'Quién ejecutó, qué regla saltó y qué se decidió.'],
  ];
  return (
    <section className="page how-page">
      <header className="page-head"><div><p className="kicker">Mut · cómo se construyó</p><h1>Cómo se construyó.</h1><p>Un proceso real, reglas deterministas y una aprobación humana. Sin caja negra.</p></div><button className="button" type="button" onClick={onBack}>Volver a casos</button></header>
      <div className="how-flow">
        {steps.map(([n, title, text]) => <div className="how-step" key={n}><span>{n}</span><b>{title}</b><p>{text}</p></div>)}
      </div>
      <div className="how-grid">
        <div className="card"><h3>Las reglas</h3><ul className="rules"><li><code>horas_pagadas &lt; horas_registradas</code><span>Falta pago: diferencia × tarifa.</span></li><li><code>horas_pagadas &gt; horas_registradas</code><span>Pago de más: diferencia × tarifa.</span></li><li><code>complemento_pagado &gt; 0 && anterior &gt; 0</code><span>Posible duplicado del complemento.</span></li></ul><p className="fine">Son reglas explícitas; se pueden leer, discutir y cambiar por RRHH.</p></div>
        <div className="card"><h3>Qué ve el aprobador</h3><p className="fine">No ve una “respuesta de IA”. Ve evidencia, importe, riesgo y la frase “no se modifica nada hasta tu OK”.</p><div className="built-quote">La evidencia va al lado de la decisión.</div></div>
      </div>
      <div className="how-grid">
        <div className="card"><h3>Arquitectura de la demo</h3><pre className="code">{`CSV
  ↓ parsePayrollCsv()
reglas deterministas
  ↓ analyzePayroll()
Caso + evidencia + propuesta
  ↓ aprobación humana
Auditoría`}</pre></div>
        <div className="card"><h3>Qué no es</h3><ul className="rules"><li>No es un chat.</li><li>No usa un LLM para decidir.</li><li>No inventa empleados ni importes.</li><li>No modifica la nómina.</li></ul><p className="fine">El CSV de la demo es un ejemplo; los datos reales los pondría la empresa.</p></div>
      </div>
      <p className="fine">Código y límites: <a href="https://github.com/substanze-house/muta" target="_blank" rel="noreferrer">substanze-house/muta</a>.</p>
    </section>
  );
}

function SettingsPage({ state, setState }: { state: State; setState: (updater: (prev: State) => State) => void }) {
  function reset() {
    if (!window.confirm('¿Borrar Tuki, Muts, casos y tareas de esta máquina?')) return;
    localStorage.removeItem(KEY);
    setState(() => initial());
  }
  return <section className="page"><header className="page-head"><div><p className="kicker">Configuración</p><h1>Ajustes</h1><p>Todo local. Sin telemetría.</p></div></header><div className="card"><h3>Motor local</h3><p className="fine">Endpoint OpenAI-compatible. En esta versión no se usa para redactar.</p><input className="text" value={state.engineUrl} onChange={event => setState(prev => ({ ...prev, engineUrl: event.target.value }))} /><div className="actions"><button className="button danger" type="button" onClick={reset}>Borrar datos locales</button></div></div></section>;
}
