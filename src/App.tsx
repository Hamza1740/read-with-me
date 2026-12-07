import { AppProvider } from './app/AppContext';
import { useRoute } from './app/router';
import { About } from './screens/About';
import { AddText } from './screens/AddText';
import { BookScreen } from './screens/BookScreen';
import { Home } from './screens/Home';
import { LevelTestScreen } from './screens/LevelTestScreen';
import { Notebook } from './screens/Notebook';
import { PrepScreen } from './screens/PrepScreen';
import { Reader } from './screens/Reader';
import { Review } from './screens/Review';
import { Scan } from './screens/Scan';
import { SettingsScreen } from './screens/SettingsScreen';
import { Stats } from './screens/Stats';

function Routes() {
  const r = useRoute();
  switch (r.name) {
    case 'test':
      return <LevelTestScreen />;
    case 'add':
      return <AddText />;
    case 'scan':
      return <Scan key={r.id ?? 'new'} bookId={r.id} />;
    case 'book':
      return <BookScreen id={r.id} />;
    case 'prep':
      return <PrepScreen key={r.id} id={r.id} />;
    case 'read':
      return <Reader key={r.id} id={r.id} />;
    case 'notebook':
      return <Notebook />;
    case 'review':
      return <Review />;
    case 'stats':
      return <Stats />;
    case 'settings':
      return <SettingsScreen />;
    case 'about':
      return <About />;
    default:
      return <Home />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <Routes />
    </AppProvider>
  );
}
