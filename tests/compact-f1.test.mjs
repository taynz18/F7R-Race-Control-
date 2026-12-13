import test from 'node:test';import assert from 'node:assert/strict';
import {attendancePages} from '../supabase/functions/_shared/attendance-card-renderer.js';
import {teamCardsSvg} from '../supabase/functions/_shared/attendance-cards.js';
test('all eleven F1 teams share one compact grid with equal Audi cards and a separate map',()=>{const names=['Mercedes','Ferrari','Red Bull Racing','McLaren','Alpine','Aston Martin','Racing Bulls','Cadillac','Haas','Williams','Audi'],pages=attendancePages({game:'F1',track:'Suzuka',fields:names.map(name=>({name}))});assert.equal(pages.length,3);assert.equal(pages[0].circuitOnly,true);assert.equal(pages[1].fields.length,11);const svg=teamCardsSvg([{driver_name:'Driver <Name>',team:'Audi',seat:1,placement:'Full-time'}],pages[1]);for(const n of names)assert.ok(svg.includes(n.toUpperCase()));assert.equal((svg.match(/width="444" height=/g)||[]).length,11);assert.match(svg,/Rajdhani/);assert.match(svg,/Driver &lt;Name&gt;/);assert.ok(!svg.includes('continued'));});

test('wide F1 strips keep all eleven teams in one cars panel without a tall image shrinking the seats',()=>{
 const names=['Mercedes','Ferrari','Red Bull Racing','McLaren','Alpine','Aston Martin','Racing Bulls','Cadillac','Haas','Williams','Audi'];
 const config={game:'F1',wideCards:true,track:'Melbourne',fields:names.map(name=>({name}))};
 const pages=attendancePages(config),grids=pages.filter(p=>p.compactFormula);
 assert.equal(grids.length,3);assert.deepEqual(grids.flatMap(p=>p.fields.map(f=>f.name)),names);
 for(const [i,page] of grids.entries()){
  const svg=teamCardsSvg([],page);assert.ok(Number(/height="(\d+)"/.exec(svg)[1])<500);assert.match(svg,/font-size="32"[^>]*>1 · Seat available/);assert.equal(svg.includes('TEAMS &amp; SEATS'),i===0);assert.equal((svg.match(/width="444" height=/g)||[]).length,page.fields.length);
 }
});

test('wide ACC and LMU preserve every car within the attachment budget including artwork',()=>{
 for(const game of ['Assetto Corsa Competizione','Le Mans Ultimate'])for(const count of [18,26,39]){
  const fields=Array.from({length:count},(_,i)=>({name:'GT3 · Car '+i})),pages=attendancePages({game,track:'Fuji',fields,wideCards:true});
  assert.ok(pages.length+1<=10);assert.deepEqual(pages.filter(p=>p.compactFormula).flatMap(p=>p.fields),fields);
 }
});
