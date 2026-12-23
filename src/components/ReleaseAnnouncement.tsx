import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LockKeyhole, RefreshCw } from 'lucide-react';
import logo from '@/assets/econnotes-release.webp';
import releaseMark from '@/assets/release-26-12.svg';
import './releaseAnnouncement.css';

type ReleaseProps = {
  message?: string | null;
};

export default function ReleaseAnnouncement({ message }: ReleaseProps) {
  useEffect(() => {
    const previous = document.title;
    document.title = 'EconNotes 26.12 · Büyük güncelleme çok yakında';
    return () => { document.title = previous; };
  }, []);

  return (
    <main className="en-release" aria-labelledby="release-headline" lang="tr">
      <div className="en-release__layout">
        <div className="en-release__brand">
          <img src={logo} alt="EconNotes" width="2000" height="2000" />
        </div>
        <div className="en-release__content">
          <div className="en-release__art">
            <img src={releaseMark} width="1200" height="404" alt="26.12" />
          </div>
          <h1 id="release-headline">Büyük güncelleme <span>çok yakında.</span></h1>
          <p>{message?.trim() || 'Güncelleme sırasında EconNotes’a erişim geçici olarak kapalı.'}</p>
          <button type="button" onClick={() => window.location.reload()}>
            <RefreshCw size={16} aria-hidden="true" />
            Durumu yenile
          </button>
        </div>
        <Link className="en-release__login" to="/login">
          <LockKeyhole size={14} aria-hidden="true" />
          Yönetici girişi
        </Link>
      </div>
    </main>
  );
}
