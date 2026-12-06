import json
from pathlib import Path
p=Path(r'C:\SubstanzeHouse\muta-v1\package.json')
d=json.loads(p.read_text(encoding='utf-8'))
d['scripts']['start']='node server/index.mjs'
d['dependencies']['ical.js']='^2.2.1'
d['dependencies']['imapflow']='^1.0.200'
d['dependencies']['tsdav']='^2.1.3'
p.write_text(json.dumps(d,indent=2)+'\n',encoding='utf-8')
print('ok')
