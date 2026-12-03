'use client';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import { fmtKg, lastTrainedText } from '@/lib/profile';

// Cartão compacto de uma pessoa: foto, nome, PRs em destaque e último treino.
export default function ProfileCard({ profile, onClick, action }) {
  const prs = Array.isArray(profile.prs) ? profile.prs : [];
  return (
    <div className="list-item profile-card" style={{ cursor: onClick ? 'pointer' : 'default' }} onClick={onClick}>
      <Avatar url={profile.avatar_url} name={profile.display_name} size={48} />
      <div className="main">
        <h3>{profile.display_name}</h3>
        <div className="faint" style={{ fontSize: 12 }}>@{profile.username}{profile.last_session_at !== undefined ? ' · ' + lastTrainedText(profile.last_session_at) : ''}</div>
        {prs.length > 0 && (
          <div className="pr-chips">
            {prs.map((p) => (
              <span className="pr-chip" key={p.name}><Icon name="trophy" size={11} /> {p.name} {fmtKg(p.kg)}</span>
            ))}
          </div>
        )}
      </div>
      {action}
    </div>
  );
}
