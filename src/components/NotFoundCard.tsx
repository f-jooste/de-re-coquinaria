import type { ReactNode } from 'react';
import './NotFoundCard.css';

// Shared by the not-found page and a built Recipe page whose Recipe is gone.
export default function NotFoundCard({ children }: { children?: ReactNode }) {
  return (
    <div className="not-found-card">
      <p className="not-found-code">404</p>
      <h1 className="not-found-title">We can't find that page</h1>
      <p className="hint not-found-hint">It may have moved or never existed. Try a search or one of the categories.</p>
      {children}
    </div>
  );
}
