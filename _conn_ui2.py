from pathlib import Path
p=Path(r'C:\SubstanzeHouse\muta-v1\src\App.tsx')
t=p.read_text(encoding='utf-8')
start=t.index('function ConnectorsPage(')
end=t.index('function SettingsPage(')
new=r'''function ConnectorsPage({ state, onMail, onCalendar, providers, onPull }: {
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

'''
t=t[:start]+new+t[end:]
p.write_text(t,encoding='utf-8')
css=Path(r'C:\SubstanzeHouse\muta-v1\src\styles.css')
c=css.read_text(encoding='utf-8')
c+='''

.icloud-form { display: grid; gap: 6px; margin: 10px 0; }
.icloud-form input { border: 1px solid var(--line); background: var(--paper); border-radius: 5px; padding: 8px 9px; font-size: 11px; }
.conn-message { font-size: 10px; color: var(--celeste); margin: 8px 0 0; line-height: 1.5; }
.conn-actions a.primary { text-decoration: none; display: inline-flex; align-items: center; }
'''
css.write_text(c,encoding='utf-8')
print('ok')
