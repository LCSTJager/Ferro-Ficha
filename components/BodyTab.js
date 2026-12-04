'use client';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import ChartCanvas from '@/components/ChartCanvas';
import BodyFigure from '@/components/BodyFigure';
import { SkeletonStats, SkeletonChart } from '@/components/Skeleton';
import { drawLineChart } from '@/lib/charts';
import { createClient } from '@/lib/supabase/client';
import { peek, put } from '@/lib/cache';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';
import { getCssVar } from '@/lib/utils';
import {
  ZONES, COL_LABEL, GENERAL_TIPS, fmtN, parseInput, latestByCol, seriesOf, dayMonth, longDate, todayISO,
  bmi, bmiClass, healthyRange, whr, whtr, waistRisk,
} from '@/lib/body';

const MEASURE_COLS = ZONES.flatMap((z) => z.cols);
const hasAnyMeasure = (r) => r.weight_kg != null || MEASURE_COLS.some((c) => r[c] != null);

export default function BodyTab() {
  const supabase = createClient();
  const cached = peek('body');
  const [profile, setProfile] = useState(cached?.profile ?? null);
  const [rows, setRows] = useState(cached?.rows ?? []);
  const [loading, setLoading] = useState(!cached);
  const [zone, setZone] = useState(null); // chave da zona aberta
  const [form, setForm] = useState(null); // 'weight' | 'all' | 'profile'
  const [themeTick, setThemeTick] = useState(0);
  const [view, setView] = useState('front');

  useEffect(() => {
    load();
    const ob = new MutationObserver(() => setThemeTick((t) => t + 1));
    ob.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => ob.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load() {
    const [{ data: prof, error: e1 }, { data: list, error: e2 }] = await Promise.all([
      supabase.from('body_profile').select('*').maybeSingle(),
      supabase.from('body_measurements').select('*').order('measured_on', { ascending: true }),
    ]);
    if (e1 || e2) toast('Não consegui carregar suas medidas: ' + (e1 || e2).message, 'error');
    else { setProfile(prof || null); setRows(list || []); put('body', { profile: prof || null, rows: list || [] }); }
    setLoading(false);
  }

  const latest = useMemo(() => latestByCol(rows), [rows]);
  const weight = latest.weight_kg;
  const height = profile?.height_cm ? Number(profile.height_cm) : null;
  const sex = profile?.sex || 'm';

  async function uid() {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.user?.id;
  }

  // grava só as colunas informadas na data (as outras medidas do dia ficam como estão)
  async function saveRow(date, patch) {
    const user_id = await uid();
    const { error } = await supabase.from('body_measurements').upsert(
      { user_id, measured_on: date, updated_at: new Date().toISOString(), ...patch },
      { onConflict: 'user_id,measured_on' },
    );
    if (error) { toast('Erro ao salvar: ' + error.message, 'error'); return false; }
    await load();
    return true;
  }

  async function clearCols(date, cols) {
    const row = rows.find((r) => r.measured_on === date);
    if (!row) return;
    const patch = Object.fromEntries(cols.map((c) => [c, null]));
    const left = { ...row, ...patch };
    const { error } = hasAnyMeasure(left)
      ? await supabase.from('body_measurements').update(patch).eq('id', row.id)
      : await supabase.from('body_measurements').delete().eq('id', row.id);
    if (error) { toast('Erro ao excluir: ' + error.message, 'error'); return; }
    await load();
  }

  async function saveProfile({ sex: s, height_cm }) {
    const user_id = await uid();
    const { error } = await supabase.from('body_profile').upsert({ user_id, sex: s, height_cm, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) { toast('Erro ao salvar: ' + error.message, 'error'); return false; }
    await load();
    return true;
  }

  if (loading) return <div><SkeletonStats count={2} /><div style={{ height: 14 }} /><SkeletonChart /></div>;

  if (!profile?.sex || !profile?.height_cm) {
    return <ProfileSetup onSave={async (p, w) => {
      const ok = await saveProfile(p);
      if (ok && w) await saveRow(todayISO(), { weight_kg: w });
      return ok;
    }} />;
  }

  const imc = bmi(weight?.last, height);
  const imcCls = bmiClass(imc);
  const range = healthyRange(height);
  const waist = latest.waist?.last;
  const hip = latest.hip?.last;
  const rWhr = whr(waist, hip, sex);
  const rWhtr = whtr(waist, height);
  const rWaist = waistRisk(waist, sex);
  const asym = ['arm', 'forearm', 'thigh', 'calf']
    .map((k) => { const z = ZONES.find((x) => x.key === k); const l = latest[z.cols[0]]?.last; const r = latest[z.cols[1]]?.last; return l != null && r != null ? { label: z.label, diff: Math.abs(l - r), big: l > r ? 'esquerdo' : 'direito' } : null; })
    .filter(Boolean);
  const imcPos = imc == null ? null : Math.min(Math.max((imc - 15) / 25, 0), 1) * 100;
  const wSeries = seriesOf(rows, 'weight_kg').slice(-40);
  const dW = weight && weight.prev != null ? weight.last - weight.prev : null;
  const accent = getCssVar('--accent');
  const faint = getCssVar('--text-faint');
  const text = getCssVar('--text');

  return (
    <div>
      <div className="body-top">
        <div className="card">
          <div className="row between"><div className="faint" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>Peso atual</div>
            <button className="icon-btn" aria-label="Registrar peso" title="Registrar peso" onClick={() => setForm('weight')}><Icon name="plus" size={16} /></button></div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 34, color: 'var(--accent)', lineHeight: 1.1, marginTop: 4 }}>{weight ? fmtN(weight.last) : '–'}<span style={{ fontSize: 14, color: 'var(--text-faint)' }}> kg</span></div>
          <div className="faint" style={{ marginTop: 6 }}>
            {weight ? <>em {longDate(weight.date)}{dW != null && dW !== 0 && <span className={dW < 0 ? 'tone-ok' : 'tone-warn'}> · {dW > 0 ? '+' : ''}{fmtN(dW)} kg</span>}</> : 'Registre seu peso'}
          </div>
        </div>
        <div className="card">
          <div className="row between"><div className="faint" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>IMC</div>
            <button className="icon-btn" aria-label="Editar sexo e altura" title="Editar sexo e altura" onClick={() => setForm('profile')}><Icon name="edit" size={15} /></button></div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 34, lineHeight: 1.1, marginTop: 4 }} className={imcCls ? 'tone-' + imcCls.tone : ''}>{imc ? fmtN(imc) : '–'}</div>
          <div className="faint" style={{ marginTop: 6 }}>{imcCls ? imcCls.label : 'Registre seu peso'}</div>
        </div>
      </div>

      {imc != null && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Onde você está</h3>
          <div className="imc-bar"><span className="imc-mark" style={{ left: imcPos + '%' }} /></div>
          <div className="imc-scale"><span>15</span><span>18,5</span><span>25</span><span>30</span><span>40</span></div>
          {range && <p className="faint" style={{ marginTop: 10 }}>Para {fmtN(height, 0)} cm, a faixa de IMC normal (18,5 a 24,9) vai de {fmtN(range[0])} a {fmtN(range[1])} kg.</p>}
          <details className="body-details" style={{ marginTop: 6 }}>
            <summary>O que o IMC não mostra</summary>
            <p>O IMC só divide peso por altura ao quadrado. Ele não separa músculo de gordura: quem treina há tempo pode cair em "sobrepeso" tendo pouca gordura. Por isso, olhe junto a cintura e as relações abaixo. Nenhum desses números é diagnóstico; para avaliação de saúde, procure um profissional.</p>
          </details>
        </div>
      )}

      <div className="card chart-card" style={{ marginBottom: 14 }}>
        <div className="row between" style={{ marginBottom: 6 }}>
          <h3 style={{ margin: 0 }}>Medidas</h3>
          <button className="btn btn-sm" onClick={() => setForm('all')}>Registrar tudo</button>
        </div>
        <div className="seg" style={{ margin: '8px 0 6px' }}>
          <button className={view === 'front' ? 'on' : ''} onClick={() => setView('front')}>Frente</button>
          <button className={view === 'back' ? 'on' : ''} onClick={() => setView('back')}>Costas</button>
        </div>
        <BodyFigure sex={sex} view={view} latest={latest} active={zone} onPick={setZone} />
      </div>

      {(rWaist || rWhtr || rWhr || asym.length > 0) && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: '0 0 4px', fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Indicadores</h3>
          {rWaist && <Metric k="Cintura" sub={sex === 'f' ? 'atenção a partir de 80 cm' : 'atenção a partir de 94 cm'} v={fmtN(waist) + ' cm'} tone={rWaist.tone} label={rWaist.label} />}
          {rWhtr && <Metric k="Cintura ÷ altura" sub="ideal abaixo de 0,50" v={fmtN(rWhtr.value, 2)} tone={rWhtr.tone} label={rWhtr.label} />}
          {rWhr && <Metric k="Cintura ÷ quadril" sub={`risco acima de ${fmtN(rWhr.limit, 2)}`} v={fmtN(rWhr.value, 2)} tone={rWhr.tone} label={rWhr.label} />}
          {asym.map((a) => (
            <Metric key={a.label} k={'Simetria · ' + a.label} sub="diferença entre os lados" v={fmtN(a.diff) + ' cm'} tone={a.diff >= 2 ? 'warn' : 'ok'} label={a.diff === 0 ? 'Iguais' : a.diff >= 2 ? 'Lado ' + a.big + ' maior' : 'Normal (' + a.big + ' um pouco maior)'} />
          ))}
          {!rWhr && <p className="faint" style={{ margin: '8px 0 0' }}>Meça cintura e quadril para ver a relação entre elas.</p>}
        </div>
      )}

      <div className="card chart-card" style={{ marginBottom: 14 }}>
        <h3>Evolução do peso</h3>
        {wSeries.length >= 2
          ? <ChartCanvas height={170} deps={[themeTick, JSON.stringify(wSeries)]} draw={(ctx, w, h, hi) => drawLineChart(ctx, w, h, wSeries.map((s) => dayMonth(s.date)), wSeries.map((s) => s.value), accent, faint, text, { hi, unit: 'kg', zoom: true })} />
          : <p className="faint" style={{ margin: 0 }}>Registre o peso em pelo menos dois dias para ver o gráfico.</p>}
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <details className="body-details">
          <summary>Como medir direito</summary>
          <ul style={{ paddingLeft: 18, margin: '6px 0 0' }}>{GENERAL_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
        </details>
      </div>

      {zone && <ZoneModal zone={ZONES.find((z) => z.key === zone)} rows={rows} latest={latest} themeTick={themeTick} onClose={() => setZone(null)} onSave={saveRow} onClear={clearCols} />}
      {form === 'weight' && <FieldsModal title="Registrar peso" fields={[{ col: 'weight_kg', label: 'Peso (kg)', min: 20, max: 400 }]} latest={latest} onClose={() => setForm(null)} onSave={saveRow} />}
      {form === 'all' && <FieldsModal title="Registrar medidas" scroll fields={[{ col: 'weight_kg', label: 'Peso (kg)', min: 20, max: 400 }, ...ZONES.flatMap((z) => z.cols.map((c) => ({ col: c, label: z.sides ? `${z.label} ${COL_LABEL[c].toLowerCase()}` : z.label, min: 10, max: 250 })))]} latest={latest} onClose={() => setForm(null)} onSave={saveRow} />}
      {form === 'profile' && <ProfileModal profile={profile} onClose={() => setForm(null)} onSave={saveProfile} />}
    </div>
  );
}

function Metric({ k, sub, v, tone, label }) {
  return (
    <div className="metric-row">
      <div className="k">{k}<small>{sub}</small></div>
      <div className="v">{v}<small className={'tone-' + tone}>{label}</small></div>
    </div>
  );
}

function ProfileFields({ sex, setSex, height, setHeight }) {
  return (
    <>
      <div className="field"><label>Sexo</label>
        <div className="sex-pick">
          <button type="button" className={sex === 'm' ? 'on' : ''} onClick={() => setSex('m')}>Masculino</button>
          <button type="button" className={sex === 'f' ? 'on' : ''} onClick={() => setSex('f')}>Feminino</button>
        </div>
      </div>
      <div className="field"><label>Altura (cm)</label><input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="Ex: 175" /></div>
    </>
  );
}

function checkProfile(sex, height) {
  const h = parseInput(height);
  if (!sex) { toast('Escolha o sexo.', 'error'); return null; }
  if (h == null || h < 100 || h > 250) { toast('Altura entre 100 e 250 cm.', 'error'); return null; }
  return { sex, height_cm: h };
}

function ProfileSetup({ onSave }) {
  const [sex, setSex] = useState('');
  const [height, setHeight] = useState('');
  const [wt, setWt] = useState('');
  const [busy, setBusy] = useState(false);
  async function go() {
    const p = checkProfile(sex, height);
    if (!p) return;
    const w = parseInput(wt);
    if (wt && (w == null || w < 20 || w > 400)) { toast('Peso entre 20 e 400 kg.', 'error'); return; }
    setBusy(true);
    await onSave(p, w);
    setBusy(false);
  }
  return (
    <div className="card">
      <h3 style={{ marginTop: 0, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Seu corpo</h3>
      <p className="faint" style={{ marginTop: 0 }}>Com sexo, altura e peso o app calcula seu IMC e desenha o boneco. Só você vê esses dados.</p>
      <ProfileFields sex={sex} setSex={setSex} height={height} setHeight={setHeight} />
      <div className="field"><label>Peso (kg)</label><input inputMode="decimal" value={wt} onChange={(e) => setWt(e.target.value)} placeholder="Ex: 78,5" /></div>
      <button className="btn btn-primary btn-block" disabled={busy} onClick={go}>Começar</button>
    </div>
  );
}

function ProfileModal({ profile, onClose, onSave }) {
  const [sex, setSex] = useState(profile.sex);
  const [height, setHeight] = useState(String(profile.height_cm ?? '').replace('.', ','));
  async function go() {
    const p = checkProfile(sex, height);
    if (p && (await onSave(p))) onClose();
  }
  return (
    <Modal onClose={onClose}>
      <div className="modal-head"><h2>Sexo e altura</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button></div>
      <ProfileFields sex={sex} setSex={setSex} height={height} setHeight={setHeight} />
      <button className="btn btn-primary btn-block" onClick={go}>Salvar</button>
    </Modal>
  );
}

// formulário genérico: várias colunas numa mesma data
function FieldsModal({ title, fields, latest, onClose, onSave, scroll }) {
  const [date, setDate] = useState(todayISO());
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  async function go() {
    const patch = {};
    for (const f of fields) {
      const raw = vals[f.col];
      if (raw == null || raw === '') continue;
      const n = parseInput(raw);
      if (n == null || n < f.min || n > f.max) { toast(`${f.label}: valor entre ${f.min} e ${f.max}.`, 'error'); return; }
      patch[f.col] = Math.round(n * 10) / 10;
    }
    if (!Object.keys(patch).length) { toast('Preencha ao menos um valor.', 'error'); return; }
    setBusy(true);
    const ok = await onSave(date, patch);
    setBusy(false);
    if (ok) { toast('Salvo.', 'success'); onClose(); }
  }
  return (
    <Modal onClose={onClose}>
      <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button></div>
      <div className="field"><label>Data</label><input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} /></div>
      <div className={scroll ? 'fields-2' : ''} style={scroll ? { maxHeight: '48vh', overflowY: 'auto', paddingRight: 2 } : undefined}>
        {fields.map((f) => (
          <div className="field" key={f.col}>
            <label>{f.label}</label>
            <input inputMode="decimal" value={vals[f.col] ?? ''} onChange={(e) => setVals({ ...vals, [f.col]: e.target.value })} placeholder={latest[f.col] ? fmtN(latest[f.col].last) : ''} />
          </div>
        ))}
      </div>
      <button className="btn btn-primary btn-block" disabled={busy} onClick={go}>Salvar</button>
    </Modal>
  );
}

// visão expandida de uma região: medir, evolução, histórico e como medir
function ZoneModal({ zone, rows, latest, themeTick, onClose, onSave, onClear }) {
  const [date, setDate] = useState(todayISO());
  const [vals, setVals] = useState({});
  const [side, setSide] = useState(zone.cols[0]);
  const [busy, setBusy] = useState(false);
  const series = seriesOf(rows, side);
  const chartSeries = series.slice(-40);
  const accent = getCssVar('--accent');
  const faint = getCssVar('--text-faint');
  const text = getCssVar('--text');

  async function go() {
    const patch = {};
    for (const c of zone.cols) {
      const raw = vals[c];
      if (raw == null || raw === '') continue;
      const n = parseInput(raw);
      if (n == null || n < 10 || n > 250) { toast('Valor entre 10 e 250 cm.', 'error'); return; }
      patch[c] = Math.round(n * 10) / 10;
    }
    if (!Object.keys(patch).length) { toast('Digite a medida.', 'error'); return; }
    setBusy(true);
    const ok = await onSave(date, patch);
    setBusy(false);
    if (ok) { setVals({}); toast('Medida salva.', 'success'); }
  }

  async function del(d) {
    const ok = await confirmDialog({ title: 'Excluir medida?', message: `${zone.label} de ${longDate(d)}.`, confirmLabel: 'Excluir' });
    if (ok) await onClear(d, zone.sides ? [side] : zone.cols);
  }

  return (
    <Modal onClose={onClose}>
      <div className="modal-head"><h2>{zone.label}</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button></div>
      <div className="fields-2" style={{ gridTemplateColumns: zone.sides ? '1fr 1fr' : '1fr' }}>
        {zone.cols.map((c) => (
          <div className="field" key={c}>
            <label>{zone.sides ? COL_LABEL[c] : 'Medida (cm)'}{zone.sides ? ' (cm)' : ''}</label>
            <input inputMode="decimal" value={vals[c] ?? ''} onChange={(e) => setVals({ ...vals, [c]: e.target.value })} placeholder={latest[c] ? fmtN(latest[c].last) : ''} />
          </div>
        ))}
      </div>
      <div className="field"><label>Data</label><input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} /></div>
      <button className="btn btn-primary btn-block" disabled={busy} onClick={go}>Salvar medida</button>

      <div className="tip-box"><strong>Como medir:</strong> {zone.tip}</div>

      {zone.sides && (
        <div className="seg" style={{ marginBottom: 10 }}>
          {zone.cols.map((c) => <button key={c} className={side === c ? 'on' : ''} onClick={() => setSide(c)}>{COL_LABEL[c]}</button>)}
        </div>
      )}
      {chartSeries.length >= 2
        ? <ChartCanvas height={150} deps={[themeTick, side, JSON.stringify(chartSeries)]} draw={(ctx, w, h, hi) => drawLineChart(ctx, w, h, chartSeries.map((s) => dayMonth(s.date)), chartSeries.map((s) => s.value), accent, faint, text, { hi, unit: 'cm', zoom: true })} />
        : <p className="faint">Registre em mais um dia para ver a evolução.</p>}
      {series.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {[...series].reverse().slice(0, 8).map((s, i, arr) => {
            const prev = arr[i + 1];
            const d = prev ? s.value - prev.value : null;
            return (
              <div className="hist-row" key={s.date}>
                <span className="d">{longDate(s.date)}</span>
                <span className="n">{fmtN(s.value)} cm</span>
                <span className="delta faint">{d != null && d !== 0 ? (d > 0 ? '+' : '') + fmtN(d) : ''}</span>
                <button className="icon-btn" aria-label="Excluir medida" title="Excluir" onClick={() => del(s.date)}><Icon name="trash" size={14} /></button>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
