import { createRoot } from 'react-dom/client';
import { HostApp } from './host/HostApp';
import { PlayerApp } from './player/PlayerApp';
import './styles.css';

const m = location.pathname.match(/^\/(?:play|p|join)\/([A-Za-z]{4})\/?$/);

createRoot(document.getElementById('root')!).render(m ? <PlayerApp code={m[1].toUpperCase()} /> : <HostApp />);
