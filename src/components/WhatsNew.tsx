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
  const [compact, setCompact] = useState(() => {
    try {
      return features.voiceChat && localStorage.getItem(releaseKey) === 'game-night-welcome-2';
    } catch {
      return false;
    }
  });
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
        onClick={() => {
          setCompact(false);
          setOpen(true);
        }}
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
          <div className="release-body" tabIndex={0} role="region" aria-labelledby="release-title">
            <h2 id="release-title">{ml ? 'വീണ്ടും സ്വാഗതം!' : 'Welcome back to Turup!'}</h2>
            <h3 className="release-label">{title}</h3>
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
                  <h4>{ml ? 'കളിക്കാം, സംസാരിക്കാം' : 'Talk while you play'}</h4>
                  <p>
                    {ml
                      ? 'സ്വകാര്യ മേശയിൽ വോയ്‌സ് അമർത്തി ചേരൂ. ആദ്യം മൈക്ക് ഓഫ് ആയിരിക്കും. കളിക്കിടെ മൈക്ക് ചിഹ്നം തൊട്ട് സംസാരിക്കാം, വീണ്ടും തൊട്ട് മ്യൂട്ട് ചെയ്യാം. ഒരേ മുറിയിലാണെങ്കിൽ ഒരു ഫോണിൽ മാത്രം വോയ്‌സ് ഉപയോഗിക്കൂ.'
                      : 'At any private table, tap Voice to join with your mic off. Tap the mic to talk, then tap again to mute. Sitting together? Use one phone for voice to avoid echo.'}
                  </p>
                </div>
              </section>
            )}
            <div className="release-thanks">
              <p>
                {ml
                  ? 'നാട്ടിൽ കൂട്ടുകാരോടും വീട്ടുകാരോടും ഒപ്പം ചീട്ടുകളിച്ച സായാഹ്നങ്ങൾ ഓർത്തപ്പോൾ, വിദേശത്ത് താമസിക്കുന്ന ഒരു ഇന്ത്യക്കാരൻ തുടങ്ങിയ ചെറിയൊരു സംരംഭമാണ് Turup.'
                  : 'Turup started as a small side project by an Indian living away from home, missing those evenings spent playing cards with friends and family.'}
              </p>
              <p>
                {ml
                  ? 'ഓരോ കളിക്കും, ഒപ്പം കൂട്ടിയ കൂട്ടുകാർക്കും, പങ്കുവെച്ച നിർദേശങ്ങൾക്കും ഹൃദയം നിറഞ്ഞ നന്ദി!'
                  : 'Thank you for every game you play, every friend you bring along and every idea you share.'}{' '}
                <span aria-hidden="true">♥</span>
              </p>
            </div>
            {!compact && features.bluff && features.ludo && (
              <section>
                <b aria-hidden="true">⚄</b>
                <div>
                  <h4>{ml ? 'ബ്ലഫും ലുഡോയും' : 'Bluff & Ludo'}</h4>
                  <p>
                    {ml ? 'കൂട്ടുകാരുടെ ബ്ലഫ് പിടിക്കൂ.' : 'Call a bluff or race home in Ludo.'}
                    {features.quickLudo &&
                      (ml ? ' സമയം കുറവാണെങ്കിൽ ക്വിക്ക് ലുഡോ കളിക്കൂ.' : ' Short on time? Try Quick Ludo.')}
                  </p>
                </div>
              </section>
            )}
            {!compact && features.tutorials && features.daily && (
              <section>
                <b aria-hidden="true">28</b>
                <div>
                  <h4>{ml ? 'ദിവസവും അഞ്ച് ചോദ്യങ്ങൾ' : 'Daily 28 challenges'}</h4>
                  <p>
                    {ml
                      ? 'മലയാളത്തിലോ ഇംഗ്ലീഷിലോ 28 പഠിക്കാം. ദിവസവും അഞ്ച് ചോദ്യങ്ങൾക്ക് ഉത്തരം കണ്ടെത്താം.'
                      : 'Learn in English or Malayalam and try five questions a day.'}
                  </p>
                </div>
              </section>
            )}
            {!compact && features.reactions && (
              <section>
                <b aria-hidden="true">☺</b>
                <div>
                  <h4>{ml ? 'മലയാളം പ്രതികരണങ്ങൾ' : 'Malayalam reactions'}</h4>
                  <p>
                    {ml ? (
                      'കൂട്ടുകാരന്റെ കളി കണ്ട് ഞെട്ടിയോ? ☺ അമർത്തി പറയൂ, “എടാ മോനേ!”'
                    ) : (
                      <>
                        Tap ☺ to send a quick <span lang="ml">“എടാ മോനേ!”</span> across the table.
                      </>
                    )}
                  </p>
                </div>
              </section>
            )}
            <p className="release-signoff">
              {ml ? 'പഴയ കൂട്ടുകാർ. പരിചിതമായ കളികൾ. അകലമില്ല.' : 'Old friends. Familiar games. No distance.'}
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setOpen(false)}>
            {ml ? 'കളിക്കാം' : 'Let’s play!'}
          </button>
        </dialog>
      )}
    </>
  );
}
