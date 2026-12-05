import App from '@root/App';
import ErrorBoundary from '@root/components/ErrorBoundary';
import { createRoot } from 'react-dom/client';

createRoot(document.querySelector('#root')!).render(<ErrorBoundary><App /></ErrorBoundary>);
