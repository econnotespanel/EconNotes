import { useEffect, useState } from 'react';
import { requestNoteFileUrl, signedNoteUrl } from '@/lib/storageUrl';

interface Props extends React.ImgHTMLAttributes<HTMLImageElement> {
  /** Veritabanında saklanan depo bağlantısı veya dosya yolu. */
  source?: string | null;
  noteId?: string;
}

/** `notes` deposundaki özel dosyaları imzalı bağlantı ile gösteren görsel bileşeni. */
const SignedImage = ({ source, noteId, ...rest }: Props) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const resolveUrl = noteId
      ? requestNoteFileUrl(noteId, 'thumbnail').then((result) => result.signedUrl)
      : signedNoteUrl(source);
    void resolveUrl.then((signed) => {
      if (active) setUrl(signed);
    });
    return () => { active = false; };
  }, [noteId, source]);

  if (!url) return <div className={rest.className} aria-hidden />;
  return <img {...rest} loading={rest.loading ?? 'lazy'} decoding={rest.decoding ?? 'async'} src={url} />;
};

export default SignedImage;
