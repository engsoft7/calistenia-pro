// Roda com: node testes/progresso.test.js   (sem dependências)
// Executa o <script> do index.html com um navegador de mentira e um relógio controlado.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const arquivo = process.argv[2] || path.join(__dirname, '..', 'index.html');
const codigo = fs.readFileSync(arquivo, 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];

function app(salvo, inicio) {
  let agora = new Date(inicio).getTime(), id = 0;
  const els = {}, ivs = new Map(), guardado = {}, ouvintes = {};
  if (salvo !== undefined) guardado.cali_stats = salvo;
  const el = () => ({ style:{}, textContent:'', innerHTML:'', className:'',
    classList:{ s:new Set(), add(c){this.s.add(c);}, remove(c){this.s.delete(c);} } });
  class D extends Date { constructor(...a) { a.length ? super(...a) : super(agora); } static now() { return agora; } }
  const ctx = vm.createContext({ Date:D, console, confirm:() => true, setTimeout:f => f(),
    setInterval:f => { ivs.set(++id, f); return id; }, clearInterval:i => ivs.delete(i),
    localStorage:{ getItem:k => k in guardado ? guardado[k] : null, setItem:(k,v) => { guardado[k] = v; } },
    window:{ addEventListener(){}, scrollTo(){} },
    document:{ hidden:false, getElementById:i => els[i] || (els[i] = el()), querySelectorAll:() => Object.values(els),
      addEventListener:(n,f) => { ouvintes[n] = f; } } });
  vm.runInContext(codigo, ctx); vm.runInContext('init()', ctx);
  const roda = c => vm.runInContext(c, ctx);
  return { roda, els, guardado, ouvintes, txt:i => String(els[i].textContent),
    vaiPara:d => { agora = new Date(d).getTime(); },
    // Passa o tempo; "vivo" diz se o navegador deixou os setInterval rodarem.
    passa(seg, vivo = true) { for (let i = 0; i < seg; i++) { agora += 1000; if (vivo) [...ivs.values()].forEach(f => f()); } },
    treina(c = "startWorkout('core')") { roda(c); for (let n = 0; n < 40 && !els['done-overlay']?.classList.s.has('show'); n++) { roda('nextStep()'); roda('skipRest()'); } roda('closeDone()'); } };
}
const marcados = h => (h.match(/week-dot done/g) || []).length;
let falhas = 0;
function teste(nome, f) { try { f(); console.log('ok     ', nome); } catch (e) { falhas++; console.log('FALHOU ', nome, '\n        ', e.message.split('\n')[0]); } }

teste('três treinos no mesmo dia valem 1 dia de sequência', () => {
  const a = app(undefined, '2026-12-23T10:00'); a.treina(); a.treina(); a.treina();
  assert.equal(a.txt('h-streak'), '1'); assert.equal(a.txt('h-wkt'), '3'); });
teste('dias seguidos somam, e faltar zera', () => {
  const a = app(undefined, '2026-12-30T10:00'); a.treina();
  a.vaiPara('2026-12-31T23:50'); a.treina(); a.vaiPara('2027-01-01T00:10'); a.treina();
  assert.equal(a.txt('h-streak'), '3');
  a.vaiPara('2027-01-02T09:00'); a.roda('updateHomeStats()'); assert.equal(a.txt('h-streak'), '3', 'hoje sem treino ainda não quebra');
  a.vaiPara('2027-01-04T09:00'); a.roda('updateHomeStats()'); assert.equal(a.txt('h-streak'), '0'); });
teste('a semana atual começa limpa no domingo', () => {
  const a = app(undefined, '2026-12-23T10:00'); a.treina(); assert.equal(marcados(a.els['week-row'].innerHTML), 1);
  a.vaiPara('2026-12-27T10:00'); a.roda('buildWeekRow()'); assert.equal(marcados(a.els['week-row'].innerHTML), 0); });
teste('o gráfico mostra os últimos 7 dias, terminando hoje', () => {
  const a = app(undefined, '2026-12-23T10:00'); a.treina();
  const dias = [...a.els['week-chart'].innerHTML.matchAll(/bar-day">(...)/g)].map(m => m[1]);
  assert.deepEqual(dias, ['Qui','Sex','Sáb','Dom','Seg','Ter','Qua']); });
teste('músculos contam as séries feitas', () => {
  const a = app(undefined, '2026-12-23T10:00'); a.treina("startWorkoutFromIds([2,6],60)");
  const v = Object.fromEntries([...a.els['muscle-bars'].innerHTML.matchAll(/<span>([^<]+)<\/span><span[^>]*>(\d+)/g)].map(m => [m[1], m[2]]));
  assert.equal(v.Pernas, '6'); assert.equal(v.Peito, '0'); assert.equal(v.Costas, '0'); });
teste('cronômetro e descanso acertam depois da tela apagada', () => {
  const a = app(undefined, '2026-12-23T10:00'); a.roda("startWorkout('core')");
  a.passa(10); assert.equal(a.txt('w-timer'), '00:10');
  a.roda('nextStep()'); a.passa(300, false); a.ouvintes.visibilitychange?.();
  assert.equal(a.txt('w-timer'), '05:10'); assert.equal(a.els['rest-overlay'].classList.s.has('show'), false); });
teste('descanso conta até o fim e volta ao exercício', () => {
  const a = app(undefined, '2026-12-23T10:00'); a.roda("startWorkout('core')"); a.roda('nextStep()');
  a.passa(44); assert.equal(a.txt('rest-count'), '1'); a.passa(1);
  assert.equal(a.els['rest-overlay'].classList.s.has('show'), false); assert.match(a.txt('w-setnum'), /Série 2/); });
teste('todos os dias dos programas podem ser feitos, e só então vem a conquista', () => {
  const a = app(undefined, '2026-12-23T10:00');
  assert.equal((a.els['prog-list'].innerHTML.match(/<button class="day-pill" onclick="startProgramDay/g) || []).length, 12);
  const dias = a.roda('PROGRAMS.flatMap(p => p.plan.map((_, i) => [p.id, i]))');
  dias.forEach(([p, i], n) => { assert.equal(a.roda('stats.star'), false); a.treina(`startProgramDay(${p},${i})`); });
  assert.equal(a.roda('stats.star'), true); });
teste('progresso da versão antiga continua', () => {
  const a = app('{"streak":31,"workouts":61,"minutes":700,"kcal":9000,"weekly":[9,9,9,9,9,9,9]}', '2026-12-23T10:00');
  assert.equal(a.txt('h-wkt'), '61'); assert.equal(a.txt('h-kcal'), '9000'); assert.equal(a.txt('h-streak'), '0');
  assert.equal((a.els['achievements'].innerHTML.match(/ach-icon done/g) || []).length, 7);
  a.treina(); const b = app(a.guardado.cali_stats, '2026-12-23T11:00');
  assert.equal(b.txt('h-streak'), '1'); assert.equal(b.txt('h-wkt'), '62'); });
teste('dado corrompido não impede o app de abrir', () => {
  for (const x of ['{quebrado', 'null', '[]', '{"days":5,"workouts":"x"}']) assert.equal(app(x, '2026-12-23T10:00').txt('h-wkt'), '0'); });
teste('resetar limpa tudo', () => {
  const a = app(undefined, '2026-12-23T10:00'); a.treina('startProgramDay(1,0)'); a.roda('resetStats()');
  assert.equal(a.txt('h-streak'), '0'); assert.ok(!a.els['prog-list'].innerHTML.includes('ex) ✓')); });
console.log('falhas:', falhas); process.exit(falhas ? 1 : 0);
