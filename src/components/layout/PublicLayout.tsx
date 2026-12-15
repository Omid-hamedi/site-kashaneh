import React, { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { MobileBottomNav } from './MobileBottomNav';
import { FloatingSupportWidgets } from '../property/FloatingSupportWidgets';
import { AnnouncementHost } from '../ui/AnnouncementRenderer';

function resolvePublicPageKey(pathname: string): string {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/properties/special')) return 'special_properties';
  if (pathname.startsWith('/properties/category')) return 'properties';
  if (pathname === '/properties' || pathname === '/search') return 'properties';
  if (pathname.startsWith('/properties/')) return 'property_detail';
  if (pathname.startsWith('/submit-ad')) return 'submit_ad';
  if (pathname.startsWith('/chatbot')) return 'chatbot';
  if (pathname.startsWith('/tools')) return 'tools';
  if (pathname.startsWith('/about')) return 'about';
  if (pathname.startsWith('/contact')) return 'contact';
  if (pathname.startsWith('/favorites') || pathname.startsWith('/compare')) {
    return 'favorites_compare';
  }
  if (pathname.startsWith('/my-requests')) return 'my_requests';
  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password')
  ) {
    return 'login';
  }
  return 'all_public';
}

export function PublicLayout({
  children,
  hideFooter = false,
  lockViewport = false,
}: {
  children: React.ReactNode;
  hideFooter?: boolean;
  lockViewport?: boolean;
}) {
  const { pathname } = useLocation();
  const pageKey = useMemo(() => resolvePublicPageKey(pathname), [pathname]);

  return (
    <div
      className={
        lockViewport
          ? 'flex h-dvh flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#050B16] dark:text-slate-100'
          : 'flex min-h-screen flex-col bg-slate-50 pb-16 text-slate-900 md:pb-0 dark:bg-[#050B16] dark:text-slate-100'
      }
    >
      <Navbar />
      <AnnouncementHost pageKey={pageKey} slot="top_bar" />
      <main
        className={
          lockViewport ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'flex-1'
        }
      >
        {!lockViewport && (
          <AnnouncementHost
            pageKey={pageKey}
            slot="inline"
            containerClassName="mx-auto max-w-7xl px-4 pt-4 sm:px-6 lg:px-8"
          />
        )}
        {children}
      </main>
      <AnnouncementHost pageKey={pageKey} slot="modal" />
      {!hideFooter && <Footer />}
      {!hideFooter && <FloatingSupportWidgets />}
      {!lockViewport && <MobileBottomNav />}
    </div>
  );
}
