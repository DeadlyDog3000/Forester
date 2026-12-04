// node tools/music_list.cjs : copy the chosen recordings from the Standards in Smoke
// library (~/SiS-ui/music) into music/, write music/CREDITS.md, and rewrite the
// track list between the markers in sfx.js. Every file there is a real recording
// on Wikimedia Commons under the licence its credit names.
const fs = require('fs'), cp = require('child_process'), path = require('path');
const SRC = process.env.HOME + '/SiS-ui/music', ROOT = path.resolve(__dirname, '..'), OUT = ROOT + '/music';
const POOLS = {
  battle: 'w_presidents w_soldiers w_reveille w_cornwallis w_brandywine w_bachmarch w_grenadiers w_cockade w_boru w_haydn100 winter_allegro summer_presto',
  march: 'w_presidents w_soldiers w_reveille w_cornwallis w_brandywine w_bachmarch w_grenadiers w_cockade w_boru s_fishers',
  over: 'l_queenmary l_letmeweep l_paix winter_largo spring_largo goldberg_capo air innomine6',
  menu: 'c_gavotte c_gavotte4 c_romance c_minuet525 c_rondeau c_aire c_barricades c_scarlatti c_telemann c_fwminuet c_boismortier ' +
        'f_peascods f_begger f_greensleeves f_aston f_haymakers f_jig s_hornpipe s_overture s_air s_allegro s_fqhornpipe s_fishers s_lowlands ' +
        't_fwoverture t_rejouissance t_zadok t_trumpet t_bourree r_flute1 r_flute2 brandenburg3 canon_guitar cello_prelude corelli_1 ' +
        'goldberg_aria innomine7 lully_turcs spring_allegro te_deum toccata',
};
const md = fs.readFileSync(SRC + '/CREDITS.md', 'utf8');
const cred = {};
for (const m of md.matchAll(/^- \*\*([\w]+)\.m4a\*\* — (.*?) — (.*?)\. Performed by (.*?)\. (.*?)(?: — (\S+))?\. Source: (\S+)$/gm))
  cred[m[1]] = { comp: m[2], piece: m[3], by: m[4], lic: m[5], licUrl: m[6] || '', page: m[7] };
const keys = [...new Set(Object.values(POOLS).join(' ').split(' '))];
const rows = [];
for (const k of keys) {
  const c = cred[k]; if (!c) throw new Error('no credit for ' + k);
  const f = SRC + '/' + k + '.m4a';
  fs.copyFileSync(f, OUT + '/' + k + '.m4a');
  const r = cp.spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const I = +[...r.matchAll(/^\s+I:\s+(-?[\d.]+) LUFS/gm)].pop()[1];
  const pools = Object.keys(POOLS).filter(p => POOLS[p].split(' ').includes(k));
  // the fife tunes came in under the sea's composer, Handel, but they are traditional
  const trad = /^Traditional/.test(c.comp) || ['s_fishers', 's_lowlands'].includes(k);
  if (trad) c.comp = 'Traditional';
  const name = (c.comp && !trad ? c.comp.replace(/^.* /, '') + ', ' : '') + c.piece;
  rows.push({ k, name, by: c.by, lic: c.lic, pools, db: +(-19.5 - I).toFixed(1), c });
}
// the list sfx.js plays from: [file, name, performers, licence, pools, gain in dB to level it]
const js = '  // (written by tools/music_list.cjs)\n' + rows.map(r =>
  `  [${JSON.stringify(r.k)}, ${JSON.stringify(r.name)}, ${JSON.stringify(r.by)}, ${JSON.stringify(r.lic)}, ${JSON.stringify(r.pools.join(' '))}, ${r.db}],`).join('\n') + '\n';
let sfx = fs.readFileSync(ROOT + '/sfx.js', 'utf8');
const a = sfx.indexOf('const MUSIC_TRACKS = [\n') + 'const MUSIC_TRACKS = [\n'.length, b = sfx.indexOf('];', a);
sfx = sfx.slice(0, a) + js + sfx.slice(b);
fs.writeFileSync(ROOT + '/sfx.js', sfx);
fs.writeFileSync(OUT + '/CREDITS.md', '# The music\n\nEvery piece in Forester is a real recording, played by the performers below and given to everyone under the licence named. Each is encoded to AAC with the silence at either end trimmed, otherwise unaltered; the game levels them to one loudness as it plays. Each file\'s page on Wikimedia Commons has its full licence and history.\n\n' +
  rows.map(r => `- **${r.k}.m4a** — ${r.c.comp} — ${r.c.piece}. Performed by ${r.by}. ${r.lic}${r.c.licUrl ? ' — ' + r.c.licUrl : ''}. Source: ${r.c.page}`).join('\n') + '\n');
console.log(rows.length, 'tracks', Object.fromEntries(Object.keys(POOLS).map(p => [p, rows.filter(r => r.pools.includes(p)).length])));
