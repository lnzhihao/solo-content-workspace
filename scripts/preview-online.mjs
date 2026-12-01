import {createServer} from 'node:http';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import worker from '../build/online-worker.mjs';

const directory = resolve(process.env.SOLO_PREVIEW_DATA_DIR || 'data');
await mkdir(directory, {recursive:true});
const db = new DatabaseSync(resolve(directory, 'online-preview.sqlite'));
const DB = {
  prepare(sql) {
    let values = [];
    return {
      bind(...parameters) { values = parameters; return this; },
      first() { return db.prepare(sql).get(...values) || null; },
      all() { return {results:db.prepare(sql).all(...values)}; },
      run() { return {meta:{changes:db.prepare(sql).run(...values).changes}}; },
    };
  },
  batch(statements) {
    db.exec('BEGIN');
    try {
      const result = statements.map(statement => statement.run());
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  },
};

const port = Number(process.env.SOLO_PREVIEW_PORT || 8768);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid preview port');
const origin = `http://127.0.0.1:${port}`;
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    const maxBytes = url.pathname === '/api/distribution/douyin/publish' ? 12 * 1024 * 1024 + 16384 : 2000000;
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maxBytes) { res.writeHead(413); return res.end(); }
      chunks.push(chunk);
    }
    const body = ['GET','HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
    const request = new Request(url,{method:req.method,headers:req.headers,body});
    const response = await worker.fetch(request,{DB});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500);
    res.end('Preview error');
  }
}).listen(port,'127.0.0.1',()=>console.log('Online worker local preview:',origin));
