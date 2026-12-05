'use client';
import { useRef, useState } from 'react';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import Avatar from '@/components/Avatar';
import PhotoCropper from '@/components/PhotoCropper';
import { toast } from '@/lib/toast';
import { CARD_PRESETS, cleanColors, gradientCss, HEX_RE } from '@/lib/cardColor';
import { USERNAME_RE, cleanUsername, uploadAvatar, cleanOldAvatars, refreshMyStats } from '@/lib/profile';

// Criar (profile = null) ou editar o próprio perfil.
export default function ProfileEditor({ supabase, profile, exerciseNames, onClose, onSaved }) {
  const editing = !!profile;
  const [username, setUsername] = useState(profile?.username || '');
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [featured, setFeatured] = useState(profile?.featured_exercises || []);
  const [photoBlob, setPhotoBlob] = useState(null); // foto nova escolhida
  const [photoPreview, setPhotoPreview] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [cardColors, setCardColors] = useState(cleanColors(profile?.card_colors));
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);
  const [cropFile, setCropFile] = useState(null); // foto escolhida, aguardando corte

  async function pickPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast('Escolha um arquivo de imagem.', 'error'); return; }
    setCropFile(file);
  }

  function cropped(blob) {
    setPhotoBlob(blob);
    setPhotoPreview(URL.createObjectURL(blob));
    setRemovePhoto(false);
    setCropFile(null);
  }

  function toggleFeatured(name) {
    setFeatured((prev) => {
      if (prev.includes(name)) return prev.filter((n) => n !== name);
      if (prev.length >= 3) { toast('Dá para destacar até 3 exercícios.', 'error'); return prev; }
      return [...prev, name];
    });
  }

  async function save() {
    const name = displayName.trim();
    if (!name) { toast('Informe como você quer aparecer.', 'error'); return; }
    if (!editing && !USERNAME_RE.test(username)) { toast('Usuário: 3 a 20 caracteres, só letras minúsculas, números e _.', 'error'); return; }

    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession(); // local, sem ida ao servidor (o proxy já valida)
      const uid = sess?.session?.user?.id;
      if (!uid) throw new Error('Sessão expirada. Entre de novo.');

      let avatarUrl = profile?.avatar_url ?? null;
      if (photoBlob) avatarUrl = await uploadAvatar(supabase, uid, photoBlob);
      else if (removePhoto) avatarUrl = null;

      const fields = { display_name: name, bio: bio.trim() || null, avatar_url: avatarUrl, featured_exercises: featured, card_colors: cleanColors(cardColors) };
      if (editing) {
        const { error } = await supabase.from('profiles').update({ ...fields, updated_at: new Date().toISOString() }).eq('user_id', uid);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('profiles').insert({ username, ...fields });
        if (error) throw error.code === '23505' ? new Error('Esse nome de usuário já está em uso.') : error;
      }
      if (photoBlob || removePhoto) await cleanOldAvatars(supabase, uid, avatarUrl);
      await refreshMyStats(supabase);
      toast(editing ? 'Perfil atualizado.' : 'Perfil criado.', 'success');
      onSaved();
    } catch (err) {
      toast('Não consegui salvar o perfil: ' + (err.message || 'tente de novo.'), 'error');
    }
    setSaving(false);
  }

  const shownPhoto = removePhoto ? null : photoPreview || profile?.avatar_url;

  return (
    <Modal onClose={() => !saving && onClose()}>
      <div className="modal-head"><h2>{editing ? 'Editar perfil' : 'Criar perfil'}</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button></div>

      <div className="profile-head" style={{ marginBottom: 12 }}>
        <Avatar url={shownPhoto} name={displayName || username} size={84} />
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-sm" onClick={() => fileRef.current?.click()}><Icon name="camera" /> Foto</button>
          {shownPhoto && <button className="btn btn-sm btn-ghost" onClick={() => { setRemovePhoto(true); setPhotoBlob(null); setPhotoPreview(null); }}>Remover</button>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
        <div className="faint" style={{ fontSize: 11 }}>A foto é opcional. Você escolhe o corte antes de enviar.</div>
      </div>

      <div className="field">
        <label>Nome de usuário</label>
        <input value={username} disabled={editing} onChange={(e) => setUsername(cleanUsername(e.target.value))} placeholder="ex: gui_treina" />
        {!editing && <div className="faint" style={{ fontSize: 11, marginTop: 4 }}>Não dá para mudar depois. Letras minúsculas, números e _.</div>}
      </div>
      <div className="field"><label>Nome de exibição</label><input value={displayName} maxLength={40} onChange={(e) => setDisplayName(e.target.value)} placeholder="Como você quer aparecer" /></div>
      <div className="field"><label>Bio (opcional)</label><textarea value={bio} maxLength={160} onChange={(e) => setBio(e.target.value)} placeholder="Ex: foco em hipertrofia, treino às 6h" /></div>

      <div className="field">
        <label>Cor do card (até 2 cores)</label>
        <div className="swatches">
          {CARD_PRESETS.map((pr) => {
            const on = JSON.stringify(cleanColors(cardColors)) === JSON.stringify(pr.colors);
            return (
              <button key={pr.id} type="button" className={'swatch' + (on ? ' on' : '')} aria-label={pr.name} title={pr.name}
                style={pr.colors.length ? { background: gradientCss(pr.colors) } : undefined} onClick={() => setCardColors(pr.colors)}>
                {!pr.colors.length && <Icon name="x" size={14} />}
              </button>
            );
          })}
        </div>
        <div className="color-custom">
          <label className="color-pick"><span>Cor 1</span>
            <input type="color" value={HEX_RE.test(cardColors[0] || '') ? cardColors[0] : '#f2b705'} onChange={(e) => setCardColors([e.target.value, ...(cardColors[1] ? [cardColors[1]] : [])])} />
          </label>
          {cardColors.length >= 1 && (cardColors[1] ? (
            <label className="color-pick"><span>Cor 2</span>
              <input type="color" value={cardColors[1]} onChange={(e) => setCardColors([cardColors[0], e.target.value])} />
            </label>
          ) : (
            <button type="button" className="btn" onClick={() => setCardColors([cardColors[0], '#8a6300'])}>+ Cor</button>
          ))}
          {cardColors.length >= 2 && <button type="button" className="btn" onClick={() => setCardColors([cardColors[0]])}>Tirar cor 2</button>}
          {cardColors.length === 0 && <button type="button" className="btn" onClick={() => setCardColors(['#f2b705'])}>Personalizar</button>}
        </div>
        <div className="color-preview" style={{ background: gradientCss(cardColors) || 'var(--surface2)' }} />
      </div>

      <div className="field">
        <label>Exercícios em destaque (até 3)</label>
        {exerciseNames.length ? (
          <div className="pr-chips" style={{ marginTop: 0 }}>
            {exerciseNames.map((n) => (
              <button key={n} type="button" className={'btn btn-sm' + (featured.includes(n) ? ' btn-primary' : '')} onClick={() => toggleFeatured(n)}>
                {featured.includes(n) && <Icon name="check" size={12} />} {n}
              </button>
            ))}
          </div>
        ) : (
          <div className="faint" style={{ fontSize: 12 }}>Aparecem depois do seu primeiro treino. Sem escolha, mostramos suas 3 maiores cargas.</div>
        )}
        <div className="faint" style={{ fontSize: 11, marginTop: 6 }}>Para cada um, o perfil mostra a maior carga que você já registrou.</div>
      </div>

      {cropFile && <PhotoCropper file={cropFile} onCancel={(msg) => { setCropFile(null); if (msg) toast(msg, 'error'); }} onDone={cropped} />}
      <button className="btn btn-primary btn-block" disabled={saving} onClick={save}>{saving ? 'Salvando...' : editing ? 'Salvar perfil' : 'Criar perfil'}</button>
    </Modal>
  );
}
