import React from 'react';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { FloatingSupportWidgets } from '../property/FloatingSupportWidgets';

export function PublicLayout({
  children,
  hideFooter = false,
  lockViewport = false,
}: {
  children: React.ReactNode;
  hideFooter?: boolean;
  lockViewport?: boolean;
}) {
  return (
    <div
      className={
        lockViewport
          ? 'flex h-dvh flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#050B16] dark:text-slate-100'
          : 'flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-[#050B16] dark:text-slate-100'
      }
    >
      <Navbar />
      <main
        className={
          lockViewport ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'flex-1'
        }
      >
        {children}
      </main>
      {!hideFooter && <Footer />}
      {!hideFooter && <FloatingSupportWidgets />}
    </div>
  );
}
