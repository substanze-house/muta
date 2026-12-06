from pathlib import Path
p=Path(r'C:\SubstanzeHouse\muta-v1\src\App.tsx')
t=p.read_text(encoding='utf-8')
# state
t=t.replace("  const [selectedCase, setSelectedCase] = useState<string | null>(null);", "  const [selectedCase, setSelectedCase] = useState<string | null>(null);\n  const [providers, setProviders] = useState<Record<string, { configured: boolean; connected: boolean }>>({});")
# effects after localStorage effect
needle="  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)); }, [state]);"
effects='''  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)); }, [state]);

  useEffect(() => {
    fetch('/api/providers').then(r => r.ok ? r.json() : null).then(data => { if (data) setProviders(data); }).catch(() => {});
  }, []);

  useEffect(() => {
    const provider = new URLSearchParams(window.location.search).get('connected');
    if (!provider) return;
    void pullConnectors();
    window.history.replaceState({}, '', window.location.pathname);
  }, []);
'''
t=t.replace(needle,effects)
# dedupe imports
t=t.replace("setState(prev => ({ ...prev, messages: [...items, ...prev.messages], audits: [{ id: uid('aud'), at: Date.now(), actor: 'Tuki', action: 'Correo importado', detail: `${items.length} mensajes` }, ...prev.audits] }));", "setState(prev => { const seen = new Set(prev.messages.map(m => m.id)); const fresh = items.filter(m => !seen.has(m.id)); return { ...prev, messages: [...fresh, ...prev.messages], audits: [{ id: uid('aud'), at: Date.now(), actor: 'Tuki', action: 'Correo importado', detail: `${fresh.length} mensajes` }, ...prev.audits] }; });")
t=t.replace("setState(prev => ({ ...prev, events: [...items, ...prev.events], audits: [{ id: uid('aud'), at: Date.now(), actor: 'Tuki', action: 'Calendario importado', detail: `${items.length} eventos` }, ...prev.audits] }));", "setState(prev => { const seen = new Set(prev.events.map(e => e.id)); const fresh = items.filter(e => !seen.has(e.id)); return { ...prev, events: [...fresh, ...prev.events], audits: [{ id: uid('aud'), at: Date.now(), actor: 'Tuki', action: 'Calendario importado', detail: `${fresh.length} eventos` }, ...prev.audits] }; });")
# add pull function before importMessages
needle2="  function importMessages(items: MailMessage[]) {"
pull='''  async function pullConnectors() {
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

'''
t=t.replace(needle2,pull+needle2)
# pass props
t=t.replace("<ConnectorsPage state={state} onMail={importMessages} onCalendar={importEvents} />", "<ConnectorsPage state={state} onMail={importMessages} onCalendar={importEvents} providers={providers} onPull={pullConnectors} />")
p.write_text(t,encoding='utf-8')
print('app ok')
