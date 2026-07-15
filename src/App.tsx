import { useEffect } from 'react';
import { Layout } from './components/Layout/Layout';
import { useStore } from './store/useStore';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import './styles/theme.css';

function App() {
  const { theme } = useStore();
  
  // Initialize global keyboard shortcuts
  useKeyboardShortcuts();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <div className="app">
      <Layout />
    </div>
  );
}

export default App;
