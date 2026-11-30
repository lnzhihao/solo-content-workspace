import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../suishouji-preview/ip/knowledge.js',import.meta.url),'utf8');
function initialize(state){
 const nodes=new Map();let writes=0;
 const context=vm.createContext({state,save:()=>writes++,esc:v=>String(v??''),$:key=>{if(!nodes.has(key))nodes.set(key,{value:'',innerHTML:'',prepend(){}});return nodes.get(key);},renderHandoffs(){},document:{createElement(){return {}},addEventListener(){}},console});
 vm.runInContext(source,context);vm.runInContext('initializeKnowledge()',context);
 return {writes,state,nodes};
}
test('opening an empty project workspace does not create or persist demonstration data',()=>{
 const result=initialize({projects:[],projectItems:[],handoffs:[]});
 assert.equal(result.writes,0);assert.equal(result.state.projects.length,0);assert.equal(result.state.projectItems.length,0);assert.equal(result.state.handoffs.length,0);
});
test('opening existing project context preserves records without a write',()=>{
 const state={projects:[{id:'p',name:'Existing project'}],projectItems:[{id:'i',projectId:'p',label:'Version',value:'abc',kind:'分支 / 版本'}],handoffs:[{id:'h',projectId:'p',title:'Context'}]};
 const before=JSON.stringify(state);const result=initialize(state);
 assert.equal(result.writes,0);assert.equal(JSON.stringify(state),before);assert.match(result.nodes.get('#item-list').innerHTML,/Version/);
});
