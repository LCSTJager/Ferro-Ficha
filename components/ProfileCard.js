'use client';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import { fmtKg, lastTrainedText } from '@/lib/profile';
import { cardTint } from '@/lib/cardColor';

// Cartão compacto de uma pessoa: foto, nome, PRs em destaque e último treino.
export default function ProfileCard({ profile, onClick, action }) {
  const prs = Array.isArray(profile.prs) ? profile.prs : [];
  const tint = cardTint(profile.card_colors);
  return (
    <div className={'list-item profile-card' + (tint ? ' ' + tint.className : '')} style={{ cursor: onClick ? 'pointer' : 'default', ...(tint?.style || {}) }} onClick={onClick}>
      <Avatar url={profile.avatar_url} name={profile.display_name} size={48} />
      <div className="main">
        <h3>{profile.display_name}</h3>
        <div className="faint pc-sub">@{profile.username}</div>
        {profile.last_session_at !== undefined && <div className="faint pc-sub">{lastTrainedText(profile.last_session_at)}</div>}
      </div>
      {action}
      {prs.length > 0 && (
        <div className="pr-chips">
          {prs.map((p) => (
            <span className="pr-chip" key={p.name}><Icon name="trophy" size={12} /><span className="nm">{p.name}</span><b>{fmtKg(p.kg)}</b></span>
          ))}
        </div>
      )}
    </div>
  );
}
