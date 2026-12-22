import {readFileSync, writeFileSync} from 'node:fs';
const files=['studio','agenda','reservas','cobros','horario','aplicacion'];
const code=files.map(name=>'// ===== '+name+' =====\n'+readFileSync(new URL('./src/'+name+'.js',import.meta.url),'utf8')).join('\n;\n');
writeFileSync(new URL('./public/lerch.js',import.meta.url),code);
