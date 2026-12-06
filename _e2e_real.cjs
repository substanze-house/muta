const { chromium } = require('C:/SubstanzeHouse/harness/node_modules/playwright');
(async()=>{const b=await chromium.launch({channel:'msedge',headless:true});const ctx=await b.newContext({viewport:{width:1600,height:1000}});const p=await ctx.newPage();
await p.goto('http://127.0.0.1:4400/',{waitUntil:'networkidle'});await p.getByRole('button',{name:/Crear Tuki/i}).first().click();await p.locator('.wizard input').first().fill('Ana');await p.getByRole('button',{name:/Crear mi Tuki/i}).click();await p.waitForTimeout(400);
await p.locator('.rail nav button').filter({hasText:'Conectores'}).click();await p.waitForTimeout(500);await p.screenshot({path:'C:/SubstanzeHouse/muta-v1/shot-connectors.png'});
console.log(await p.evaluate(()=>({google:document.body.innerText.includes('Configurar Google'),microsoft:document.body.innerText.includes('Configurar Microsoft'),icloud:document.body.innerText.includes('Conectar iCloud'),service:document.body.innerText.includes('OAuth sin configurar')})));
await b.close();})();
