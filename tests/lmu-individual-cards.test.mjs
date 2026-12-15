import test from 'node:test';import assert from 'node:assert/strict';
import {attendancePages} from '../supabase/functions/_shared/attendance-card-renderer.js';
import {teamCardsSvg} from '../supabase/functions/_shared/attendance-cards.js';
const config={game:'Le Mans Ultimate',individualDrivers:true,tierRank:1,wideCards:true,twoSeats:false,track:'Fuji',fields:[{name:'Hypercar · Alpine'},{name:'LMGT3 · Mercedes'}]};
test('LMU individual cards show every driver sharing a car, grouped by class without team seats',()=>{
 const rows=[...['Răzvan 🇷🇴','Driver Two','Driver Three'].map(driver_name=>({team:'Hypercar · Alpine',driver_name,placement:'Full-time'})),{team:'LMGT3 · Mercedes',driver_name:'GT Driver',placement:'Full-time'},{team:'Hypercar · Alpine',driver_name:'Pending reserve',placement:'Reserve'},{team:'Hypercar · Alpine',driver_name:'Confirmed driver',placement:'Reserve',confirmed_at:'now'},{team:'Hypercar · Alpine',driver_name:'Absent driver',placement:'Full-time',checked_out_at:'now'}],before=JSON.stringify(rows);
 const pages=attendancePages(config,rows),hyper=pages.find(p=>p.driverClass==='Hypercar'),gt=pages.find(p=>p.driverClass==='LMGT3');
 assert.equal(hyper.driverEntries.length,4);assert.equal(gt.driverEntries.length,1);
 const svg=teamCardsSvg(rows,hyper);for(const name of ['Răzvan 🇷🇴','Driver Two','Driver Three','Confirmed driver'])assert.ok(svg.includes(name));
 assert.match(svg,/Confirmed reserve/);assert.match(svg,/card-rise/);assert.doesNotMatch(svg,/Seat available|0\/2|Pending reserve|Absent driver|GT Driver/);assert.equal(JSON.stringify(rows),before);
 assert.equal(pages[0].circuitOnly,true);assert.equal(pages.at(-1).responseOnly,true);
});
test('empty LMU classes explain automatic assignment and busy rosters fit attachment limits',()=>{
 const empty=attendancePages(config).find(p=>p.driverClass==='Hypercar');assert.match(teamCardsSvg([],empty),/assigned car appears automatically/);
 const rows=Array.from({length:100},(_,i)=>({team:(i%2?'Hypercar · Alpine':'LMGT3 · Mercedes'),driver_name:'Driver '+i,placement:'Full-time'}));
 const pages=attendancePages(config,rows);assert.ok(pages.length<=8);assert.equal(pages.flatMap(p=>p.driverEntries||[]).length,100);
});
test('F1, ACC, legacy LMU and open entry keep their existing rendering paths',()=>{
 for(const patch of [{game:'F1'},{game:'Assetto Corsa Competizione'},{individualDrivers:false},{openEntry:true}])assert.ok(attendancePages({...config,...patch}).every(p=>!p.driverClass));
});