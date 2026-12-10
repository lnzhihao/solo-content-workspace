import {createInterface} from 'node:readline';
const lines = createInterface({input:process.stdin, crlfDelay:Infinity});
for await (const line of lines) {
  if (!line.trim()) continue;
  let reply;
  try { reply = respondHandoff(JSON.parse(line)); }
  catch { reply = {jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}}; }
  if (reply) process.stdout.write(JSON.stringify(reply)+'\n');
}
