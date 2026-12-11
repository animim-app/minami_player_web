'use client';

import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import { useState } from 'react';
import { MdAddCircleOutline, MdClose, MdContentCopy, MdLogout, MdMeetingRoom, MdStar } from 'react-icons/md';

import { stopTaps } from './Overlays';

export interface WatchParty {
  roomId?: string;
  participants?: { id: string; name: string; avatar?: string; host?: boolean }[];
  onCreate: () => void;
  onJoin: (roomId: string) => void;
  onLeave: () => void;
}

/** The watch party sheet (UI only; the callbacks do the work), as a dialog in the middle of the player so it works in fullscreen. */
export function WatchPanel({ party, onClose }: { party: WatchParty; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);

  return (
    <div className="minami-shade" ref={stopTaps} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="minami-party" role="dialog" aria-label="Watch Party" onKeyDown={(e) => e.stopPropagation()}>
        <div className="minami-party-head">
          <h2 className="minami-party-title">Watch Party</h2>
          <IconButton size="small" color="inherit" aria-label="Kapat" onClick={onClose}><MdClose /></IconButton>
        </div>

        {party.roomId ? (
          <>
            <div className="minami-party-code">
              <span>Oda kodu: <b>{party.roomId}</b></span>
              <Button
                size="small" color="inherit" startIcon={<MdContentCopy />}
                onClick={() => void navigator.clipboard.writeText(party.roomId!).then(() => setCopied(true), () => {})}
              >
                {copied ? 'Kopyalandı' : 'Kopyala'}
              </Button>
            </div>
            <h3 className="minami-party-subtitle">Odadakiler</h3>
            <ul className="minami-party-people">
              {party.participants?.map((p) => (
                <li key={p.id} className="minami-party-person">
                  <Avatar src={p.avatar} alt="">{p.name[0]?.toUpperCase()}</Avatar>
                  <span>{p.name}</span>
                  <small>{p.host ? <><MdStar /> Yönetici</> : 'İzleyici'}</small>
                </li>
              ))}
            </ul>
            <Button variant="contained" color="error" startIcon={<MdLogout />} onClick={party.onLeave}>Odayı terk et</Button>
          </>
        ) : (
          <>
            <p className="minami-party-note">Bu bölüm için ortak izleme odası oluştur veya bir koda katıl.</p>
            <TextField size="small" label="Oda kodu" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
            <Button variant="contained" color="error" startIcon={<MdAddCircleOutline />} onClick={party.onCreate}>Oda oluştur</Button>
            <Button variant="outlined" color="inherit" startIcon={<MdMeetingRoom />} disabled={!code.trim()} onClick={() => party.onJoin(code.trim().toLowerCase())}>Koda katıl</Button>
          </>
        )}
      </div>
    </div>
  );
}
