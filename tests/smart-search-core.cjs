const assert = require('node:assert/strict');
const { calculate, timerMinutes, bookmarkMatches } = require('../smart-search.js');
for (const [source, expected] of [
  ['25*4',100], ['(2+3)*4',20], ['1,5 + 2.5',4], ['0.1+0.2',0.3],
  ['2^3^2',512], ['2 ** 3',8], ['-2^2',-4], ['2^-2',0.25], ['200*15%',30],
  ['−5 × (3 + 2)',-25], ['8 ÷ 2',4], ['1e3 + 2',1002]
]) assert.equal(calculate(source), expected, source);
for (const source of ['', '42', '1/0', '0/0', '(2+3', '2+3)', '2 3+4', '2;alert(1)', 'Math.random()', 'globalThis.x=1', '2^99999', '('.repeat(30)+'1+1'+')'.repeat(30), '1+'.repeat(100)+'1']) assert.equal(calculate(source), null, source);
for (const text of ['таймер 15','Таймер на 15 минут','timer 15m','timer 15 min']) assert.equal(timerMinutes(text),15);
for (const text of ['таймер 0','таймер 1441','таймер 1.5','таймер','timer 15 nonsense']) assert.equal(timerMinutes(text),null);
assert.equal(timerMinutes('таймер 1440'),1440);
const bookmarks = [{name:'My GitHub',url:'https://github.com/one'}, {name:'GitHub',url:'https://github.com/two'}, {name:'Ёлка',url:'https://example.com'}];
assert.equal(bookmarkMatches('git',bookmarks)[0].name,'GitHub');
assert.equal(bookmarkMatches('github two',bookmarks)[0].name,'GitHub');
assert.equal(bookmarkMatches('елка',bookmarks)[0].name,'Ёлка');
assert.equal(bookmarkMatches('missing',bookmarks).length,0);
console.log('PASS: safe arithmetic precedence/decimals/percentages, bounded parsing, timer commands and local bookmark matching');
