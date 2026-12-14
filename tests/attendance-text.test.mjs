import test from 'node:test';
import assert from 'node:assert/strict';
import {graphemes,emojiCode,emojiAssetPath,wrapCardLines,inlineAttendanceText} from '../supabase/functions/_shared/attendance-text.js';
import {teamCardsSvg} from '../supabase/functions/_shared/attendance-cards.js';
test('flags, joined emoji and styled letters wrap without breaking characters',()=>{
 const england='🏴\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}';
 assert.equal(graphemes('🇸🇪👨‍👩‍👧‍👦'+england).length,3);
 assert.equal(emojiCode('🇸🇪'),'1f1f8_1f1ea');assert.equal(emojiCode('❤️'),'2764');
 assert.equal(emojiCode(england),'1f3f4_e0067_e0062_e0065_e006e_e0067_e007f');
 assert.equal(emojiAssetPath(emojiCode(england)),'third_party/region-flags/png/GB-ENG.png');assert.equal(emojiAssetPath(emojiCode('🇸🇪')),'third_party/region-flags/png/SE.png');
 assert.deepEqual(wrapCardLines('𝓣𝓪𝓶𝓼𝓴 🇸🇪',6),['𝓣𝓪𝓶𝓼𝓴','🇸🇪']);
 assert.deepEqual(wrapCardLines('abc🇩🇪def',5),['abc🇩🇪…']);
});
const face=(name,covers)=>({name,font:{charToGlyphIndex:c=>covers(c)?1:0,getAdvanceWidth:(s,size)=>graphemes(s).length*size*.5}});
const faces=[face('Rajdhani',c=>c.codePointAt(0)<128),face('Noto Sans',c=>c.codePointAt(0)<10000),face('Noto Sans Math',()=>true)];
test('mixed names use fallback fonts and full flag images with measured spacing',()=>{
 const svg=inlineAttendanceText('<text x="19" y="50" font-family="Rajdhani" font-size="32" fill="#fff" data-max-width="100">Bán 𝓣 🇸🇪 &amp; &lt;</text>',faces,{'1f1f8_1f1ea':'data:image/png;base64,flag'});
 assert.match(svg,/font-family="Noto Sans"/);assert.match(svg,/font-family="Noto Sans Math"/);assert.match(svg,/>𝓣<\/text>/);assert.match(svg,/<image href="data:image\/png;base64,flag"/);assert.match(svg,/&amp; &lt;/);assert.doesNotMatch(svg,/scale\(1 1\)/);
});
test('unavailable glyphs or emoji fall back to the existing native text renderer',()=>{
 assert.throws(()=>inlineAttendanceText('<text>🇩🇪</text>',faces,{}),/Emoji unavailable/);
 assert.throws(()=>inlineAttendanceText('<text>𝓣</text>',faces.slice(0,1),{}),/Name glyph unavailable/);
});
test('attendance preserves original names for F1, ACC and LMU',()=>{
 for(const game of ['F1','Assetto Corsa Competizione','Le Mans Ultimate']){
 const rows=[{driver_name:'𝓣𝓪𝓶𝓼𝓴 🇸🇪',placement:'Full-time',team:'Honda',seat:1}],before=JSON.stringify(rows);
 const svg=teamCardsSvg(rows,{game,compactFormula:true,wideCards:true,twoSeats:true,fields:[{name:'Honda'}]});
 assert.match(svg,/𝓣𝓪𝓶𝓼𝓴 🇸🇪/);assert.match(svg,/data-max-width="406"/);assert.equal(JSON.stringify(rows),before);
 }
});