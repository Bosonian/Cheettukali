import { useEffect, useRef, useState } from 'react';
import { features } from '../../shared/features.js';
import { needsReleaseNote, release, releaseKey } from '../utils/updates.js';
import '../styles/updates.css';

// Capture legacy installations before the Wi-Fi hook creates its first device token.
const returning = (() => {
  try {
    return features.whatsNew && needsReleaseNote(localStorage);
  } catch {
    return false;
  }
})();

export function WhatsNew({ canShow, ml }: { canShow: boolean; ml: boolean }) {
  const [open, setOpen] = useState(() => {
    try {
      return (
        canShow &&
        returning &&
        !sessionStorage.getItem('cardtable_last_room') &&
        localStorage.getItem(releaseKey) !== release
      );
    } catch {
      return false;
    }
  });
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    const dialog = ref.current!;
    dialog.showModal();
    try {
      localStorage.setItem(releaseKey, release);
    } catch {}
    const closeElsewhere = (event: StorageEvent) => {
      if (event.key === releaseKey && event.newValue === release) setOpen(false);
    };
    window.addEventListener('storage', closeElsewhere);
    return () => {
      window.removeEventListener('storage', closeElsewhere);
      dialog.close();
    };
  }, [open]);
  const title = ml ? 'എന്തൊക്കെയാണ് പുതിയത്?' : 'What’s new';
  return (
    <>
      <button
        className="clean-footer-pill"
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {title}
      </button>
      {open && (
        <dialog
          className="turup-sheet release-note"
          aria-labelledby="release-title"
          ref={ref}
          onCancel={() => setOpen(false)}
          lang={ml ? 'ml' : 'en'}
        >
          <header>
            <span className="release-brand">
              <img src="/icons/icon-192.png" alt="" width="34" height="34" /> Turup
            </span>
            <button
              className="sheet-close"
              aria-label={ml ? 'അടയ്ക്കുക' : 'Close updates'}
              onClick={() => setOpen(false)}
            >
              ✕
            </button>
          </header>
          <h2 id="release-title">{ml ? title : 'What’s new at Turup'}</h2>
          {features.voiceChat && (
            <section>
              <b aria-hidden="true">
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 26 26"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="2.5"
                >
                  <path d="M3 11v4m5-9v14m5-18v22m5-16v10m5-7v4" />
                </svg>
              </b>
              <div>
                <h3>{ml ? 'കളിക്കാം, സംസാരിക്കാം' : 'Talk while you play'}</h3>
                <p>
                  {ml
                    ? 'സ്വകാര്യ മുറിയിൽ Voice അമർത്തുക. നിങ്ങൾ ഓൺ ചെയ്താൽ മാത്രം മൈക്ക് പ്രവർത്തിക്കും.'
                    : 'Tap Voice at a private table. Your mic stays off until you turn it on.'}
                </p>
              </div>
            </section>
          )}
          {features.bluff && features.ludo && (
            <section>
              <b aria-hidden="true">⚄</b>
              <div>
                <h3>{ml ? 'ബ്ലഫും ലുഡോയും' : 'Bluff & Ludo'}</h3>
                <p>
                  {ml
                    ? 'കൂട്ടുകാരുടെ ബ്ലഫ് പിടിക്കൂ. സമയം കുറവാണെങ്കിൽ ക്വിക്ക് ലുഡോ കളിക്കൂ.'
                    : 'Call a friend’s bluff or race home in Ludo. Short on time? Try Quick Ludo.'}
                </p>
              </div>
            </section>
          )}
          {features.tutorials && features.daily && (
            <section>
              <b aria-hidden="true">28</b>
              <div>
                <h3>{ml ? 'ദിവസവും അഞ്ച് ചോദ്യങ്ങൾ' : 'Daily 28 challenges'}</h3>
                <p>
                  {ml
                    ? 'മലയാളത്തിലോ ഇംഗ്ലീഷിലോ 28 പഠിക്കാം. ദിവസവും അഞ്ച് ചോദ്യങ്ങൾക്ക് ഉത്തരം കണ്ടെത്താം.'
                    : 'Learn 28 in English or Malayalam, then try five questions in the daily challenge.'}
                </p>
              </div>
            </section>
          )}
          <button type="button" className="btn btn-primary" onClick={() => setOpen(false)}>
            {ml ? 'കളിക്കാം' : 'Back to the lobby'}
          </button>
        </dialog>
      )}
    </>
  );
}
