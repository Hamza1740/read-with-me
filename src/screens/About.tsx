import { useApp } from '../app/AppContext';
import { Screen } from '../components/Layout';

export function About() {
  const { pack } = useApp();
  return (
    <Screen title="About" back={{ name: 'settings' }}>
      <h2>Read With Me</h2>
      <p>
        Read real books in a language you are still learning. The app learns which words you know, tells you which texts fit
        your level, marks only the rare words, and gives help in one tap.
      </p>
      <p className="small muted">
        Works offline. No account. Your reading and words stay on this phone. No AI service is used; all help comes from word
        lists and dictionaries stored in the app.
      </p>
      <h2 className="section">How the numbers work</h2>
      <p className="small">
        <b>Coverage</b> is the share of running words in a text that you know (names and numbers are left out). Reading research
        (Paul Nation and others) suggests about 98% known words for comfortable reading and 95% as a minimum.
      </p>
      <p className="small muted">
        Read With Me counts base words (run, ran, running = one word), not word families (happy, happiness, unhappy), so its
        numbers run a little lower than the research figures.
      </p>
      <h2 className="section">Data credits</h2>
      <p className="small">
        Language pack <b>{pack.meta.id}</b> v{pack.meta.version}, licensed {pack.meta.licence}:
      </p>
      <ul className="small bullets">
        {pack.meta.credits.map((c) => (
          <li key={c}>{c}</li>
        ))}
        <li>Urdu font: Noto Nastaliq Urdu (SIL Open Font Licence)</li>
        <li>Text recognition: Tesseract.js (Apache 2.0)</li>
      </ul>
      <p className="small muted">App code: MIT licence.</p>
    </Screen>
  );
}
