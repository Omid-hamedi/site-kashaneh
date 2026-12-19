import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { getOrCreateGuestViewerId } from '../services/httpClient';
import { kashanehApi } from '../services/kashanehApi';
import { setCentralPublicSiteUrl, syncDocumentFavicon } from '../lib/utils';
import type { AnnouncementMessage, UiVisibilityRule } from '../types/kashaneh';

interface SiteExperienceContextValue {
  visibilityByKey: Record<string, UiVisibilityRule>;
  visibilityLoaded: boolean;
  visibilityRevision: number;
  messagesRevision: number;
  publicSiteUrl: string;
  faviconUrl: string;
  googleSiteVerification: string;
  isDesktopViewport: boolean;
  refreshVisibility: () => Promise<void>;
  refreshMessages: () => void;
  getRule: (sectionKey: string) => UiVisibilityRule | undefined;
  isVisibleOnDesktop: (sectionKey: string) => boolean;
  isVisibleOnMobile: (sectionKey: string) => boolean;
  isVisibleAnyDevice: (sectionKey: string) => boolean;
  isVisibleCurrentViewport: (sectionKey: string) => boolean;
  getResponsiveVisibilityClass: (sectionKey: string) => string;
  usePageMessages: (pageKey: string) => {
    messages: AnnouncementMessage[];
    loading: boolean;
    dismissMessage: (message: AnnouncementMessage) => Promise<void>;
  };
}

const SiteExperienceContext = createContext<SiteExperienceContextValue | undefined>(undefined);

function resolvePageMessagesCacheKey(userId?: string): string {
  if (userId) return `usr:${userId}`;
  return `gst:${getOrCreateGuestViewerId()}`;
}

export function SiteExperienceProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isPrimaryAdmin } = useAuth();
  const [visibilityByKey, setVisibilityByKey] = useState<Record<string, UiVisibilityRule>>({});
  const [visibilityLoaded, setVisibilityLoaded] = useState(false);
  const [visibilityRevision, setVisibilityRevision] = useState(0);
  const [messagesRevision, setMessagesRevision] = useState(0);
  const [publicSiteUrl, setPublicSiteUrl] = useState('');
  const [faviconUrl, setFaviconUrl] = useState('');
  const [googleSiteVerification, setGoogleSiteVerification] = useState('');
  const [sessionDismissedByScope, setSessionDismissedByScope] = useState<Record<string, string[]>>({});
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (ev: MediaQueryListEvent) => setIsDesktopViewport(ev.matches);
    setIsDesktopViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const refreshVisibility = useCallback(async () => {
    try {
      const res = await kashanehApi.getPublicVisibilityRules();
      setVisibilityByKey(res.byKey);
      setVisibilityRevision((prev) => prev + 1);
    } catch {
      // Keep defaults / last known map cleanly without breaking UI
    } finally {
      setVisibilityLoaded(true);
    }
  }, []);

  const refreshMessages = useCallback(() => {
    setMessagesRevision((prev) => prev + 1);
  }, []);

  useEffect(() => {
    void refreshVisibility();
  }, [refreshVisibility, user?.id, isPrimaryAdmin]);

  useEffect(() => {
    setMessagesRevision((prev) => prev + 1);
  }, [user?.id, user?.role, isAuthenticated]);

  useEffect(() => {
    let active = true;
    void kashanehApi.getPublicSiteSummary().then((summary) => {
      if (!active) return;
      setPublicSiteUrl(summary.publicSiteUrl);
      setFaviconUrl(summary.faviconUrl);
    });
    void kashanehApi.getPublicSeoSummary().then((seoSummary) => {
      if (!active) return;
      setGoogleSiteVerification(seoSummary.googleSiteVerification);
    });
    const onVisUpdated = () => {
      void refreshVisibility();
    };
    const onMsgsUpdated = () => {
      setMessagesRevision((prev) => prev + 1);
    };
    const onSiteSettingsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ publicSiteUrl?: string; faviconUrl?: string; brandLogoUrl?: string }>)?.detail;
      if (detail) {
        if (detail.publicSiteUrl !== undefined) {
          setPublicSiteUrl(detail.publicSiteUrl || '');
          setCentralPublicSiteUrl(detail.publicSiteUrl || '');
        }
        if (detail.faviconUrl !== undefined || detail.brandLogoUrl !== undefined) {
          setFaviconUrl(detail.faviconUrl || '');
          syncDocumentFavicon(detail.faviconUrl, detail.brandLogoUrl);
        }
      }
    };
    window.addEventListener('kashaneh:visibility-updated', onVisUpdated);
    window.addEventListener('kashaneh:messages-updated', onMsgsUpdated);
    window.addEventListener('kashaneh:site-settings-updated', onSiteSettingsUpdated);
    return () => {
      active = false;
      window.removeEventListener('kashaneh:visibility-updated', onVisUpdated);
      window.removeEventListener('kashaneh:messages-updated', onMsgsUpdated);
      window.removeEventListener('kashaneh:site-settings-updated', onSiteSettingsUpdated);
    };
  }, [refreshVisibility]);

  const getRule = useCallback(
    (sectionKey: string) => visibilityByKey[sectionKey],
    [visibilityByKey]
  );

  const isVisibleOnDesktop = useCallback(
    (sectionKey: string) => {
      const rule = visibilityByKey[sectionKey];
      if (!rule) return true;
      return Boolean(rule.effectiveDesktopVisible);
    },
    [visibilityByKey]
  );

  const isVisibleOnMobile = useCallback(
    (sectionKey: string) => {
      const rule = visibilityByKey[sectionKey];
      if (!rule) return true;
      return Boolean(rule.effectiveMobileVisible);
    },
    [visibilityByKey]
  );

  const isVisibleAnyDevice = useCallback(
    (sectionKey: string) => isVisibleOnDesktop(sectionKey) || isVisibleOnMobile(sectionKey),
    [isVisibleOnDesktop, isVisibleOnMobile]
  );

  const isVisibleCurrentViewport = useCallback(
    (sectionKey: string) =>
      isDesktopViewport ? isVisibleOnDesktop(sectionKey) : isVisibleOnMobile(sectionKey),
    [isDesktopViewport, isVisibleOnDesktop, isVisibleOnMobile]
  );

  const getResponsiveVisibilityClass = useCallback(
    (sectionKey: string) => {
      const desk = isVisibleOnDesktop(sectionKey);
      const mob = isVisibleOnMobile(sectionKey);
      if (!desk && !mob) return 'hidden';
      if (desk && !mob) return 'max-lg:hidden';
      if (!desk && mob) return 'lg:hidden';
      return '';
    },
    [isVisibleOnDesktop, isVisibleOnMobile]
  );

  const viewerScopeKey = resolvePageMessagesCacheKey(user?.id);

  const markSessionDismissed = useCallback(
    (messageId: string, version: number) => {
      const token = `${messageId}:v${version}`;
      setSessionDismissedByScope((prev) => {
        const current = prev[viewerScopeKey] || [];
        if (current.includes(token)) return prev;
        return {
          ...prev,
          [viewerScopeKey]: [...current, token],
        };
      });
    },
    [viewerScopeKey]
  );

  const usePageMessagesHook = useCallback(
    (pageKey: string) => {
      const [messages, setMessages] = useState<AnnouncementMessage[]>([]);
      const [loading, setLoading] = useState(false);

      useEffect(() => {
        let active = true;
        setLoading(true);
        kashanehApi
          .getActiveMessages(pageKey)
          .then((res) => {
            if (!active) return;
            setMessages(res.results);
          })
          .catch(() => {
            if (!active) return;
            setMessages([]);
          })
          .finally(() => {
            if (active) setLoading(false);
          });
        return () => {
          active = false;
        };
      }, [pageKey, messagesRevision, viewerScopeKey]);

      const dismissedTokens = sessionDismissedByScope[viewerScopeKey] || [];

      const visibleMessages = useMemo(
        () =>
          messages.filter((m) => !dismissedTokens.includes(`${m.id}:v${m.version}`)),
        [messages, dismissedTokens]
      );

      const handleDismiss = useCallback(
        async (message: AnnouncementMessage) => {
          markSessionDismissed(message.id, message.version);
          try {
            await kashanehApi.dismissMessage(message.id);
          } catch {
            // Keep dismissed in current UI session even if network drops transiently
          }
        },
        []
      );

      return {
        messages: visibleMessages,
        loading,
        dismissMessage: handleDismiss,
      };
    },
    [messagesRevision, viewerScopeKey, sessionDismissedByScope, markSessionDismissed]
  );

  const value = useMemo<SiteExperienceContextValue>(
    () => ({
      visibilityByKey,
      visibilityLoaded,
      visibilityRevision,
      messagesRevision,
      publicSiteUrl,
      faviconUrl,
      googleSiteVerification,
      isDesktopViewport,
      refreshVisibility,
      refreshMessages,
      getRule,
      isVisibleOnDesktop,
      isVisibleOnMobile,
      isVisibleAnyDevice,
      isVisibleCurrentViewport,
      getResponsiveVisibilityClass,
      usePageMessages: usePageMessagesHook,
    }),
    [
      visibilityByKey,
      visibilityLoaded,
      visibilityRevision,
      messagesRevision,
      publicSiteUrl,
      faviconUrl,
      googleSiteVerification,
      isDesktopViewport,
      refreshVisibility,
      refreshMessages,
      getRule,
      isVisibleOnDesktop,
      isVisibleOnMobile,
      isVisibleAnyDevice,
      isVisibleCurrentViewport,
      getResponsiveVisibilityClass,
      usePageMessagesHook,
    ]
  );

  return (
    <SiteExperienceContext.Provider value={value}>{children}</SiteExperienceContext.Provider>
  );
}

export function useSiteExperience() {
  const ctx = useContext(SiteExperienceContext);
  if (!ctx) {
    throw new Error('useSiteExperience must be used inside SiteExperienceProvider');
  }
  return ctx;
}
