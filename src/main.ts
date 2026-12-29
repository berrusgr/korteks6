import './styles/main.css';
import { KorteksApp } from './core/app';

const root = document.getElementById('app');

if (root) {
  const app = new KorteksApp(root);
  app.start();
}
