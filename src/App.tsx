/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { CompareProvider } from './contexts/CompareContext';
import { MapConfigProvider } from './contexts/MapConfigContext';
import { SiteExperienceProvider } from './contexts/SiteExperienceContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { ScrollToTop } from './components/layout/ScrollToTop';

const HomePage = lazy(() =>
  import('./pages/public/HomePage').then((m) => ({ default: m.HomePage }))
);
const PropertiesPage = lazy(() =>
  import('./pages/public/PropertiesPage').then((m) => ({ default: m.PropertiesPage }))
);
const CategoryPage = lazy(() =>
  import('./pages/public/CategoryPage').then((m) => ({ default: m.CategoryPage }))
);
const PropertyDetailPage = lazy(() =>
  import('./pages/public/PropertyDetailPage').then((m) => ({ default: m.PropertyDetailPage }))
);
const SubmitAdPage = lazy(() =>
  import('./pages/public/SubmitAdPage').then((m) => ({ default: m.SubmitAdPage }))
);
const MyRequestsPage = lazy(() =>
  import('./pages/public/MyRequestsPage').then((m) => ({ default: m.MyRequestsPage }))
);
const ToolsPage = lazy(() =>
  import('./pages/public/ToolsPage').then((m) => ({ default: m.ToolsPage }))
);
const CalculatorToolPage = lazy(() =>
  import('./pages/public/CalculatorToolPage').then((m) => ({ default: m.CalculatorToolPage }))
);
const CommissionToolPage = lazy(() =>
  import('./pages/public/CommissionToolPage').then((m) => ({ default: m.CommissionToolPage }))
);
const FavoritesPage = lazy(() =>
  import('./pages/public/FavoritesPage').then((m) => ({ default: m.FavoritesPage }))
);
const ComparePage = lazy(() =>
  import('./pages/public/ComparePage').then((m) => ({ default: m.ComparePage }))
);
const AboutPage = lazy(() =>
  import('./pages/public/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/public/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const FaqPage = lazy(() =>
  import('./pages/public/FaqPage').then((m) => ({ default: m.FaqPage }))
);
const TermsPage = lazy(() =>
  import('./pages/public/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/public/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const ChatbotPage = lazy(() =>
  import('./pages/public/ChatbotPage').then((m) => ({ default: m.ChatbotPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const SignUpPage = lazy(() =>
  import('./pages/auth/SignUpPage').then((m) => ({ default: m.SignUpPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);

const AdminLoginPage = lazy(() =>
  import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminPropertiesPage = lazy(() =>
  import('./pages/admin/AdminPropertiesPage').then((m) => ({ default: m.AdminPropertiesPage }))
);
const AdminPropertyDetailPage = lazy(() =>
  import('./pages/admin/AdminPropertyDetailPage').then((m) => ({
    default: m.AdminPropertyDetailPage,
  }))
);
const AdminPropertyFormPage = lazy(() =>
  import('./pages/admin/AdminPropertyFormPage').then((m) => ({
    default: m.AdminPropertyFormPage,
  }))
);
const AdminActiveAreasPage = lazy(() =>
  import('./pages/admin/AdminActiveAreasPage').then((m) => ({
    default: m.AdminActiveAreasPage,
  }))
);
const AdminRegisteredUsersPage = lazy(() =>
  import('./pages/admin/AdminRegisteredUsersPage').then((m) => ({
    default: m.AdminRegisteredUsersPage,
  }))
);
const AdminConfidentialPage = lazy(() =>
  import('./pages/admin/AdminConfidentialPage').then((m) => ({ default: m.AdminConfidentialPage }))
);
const SharedConfidentialMapPage = lazy(() =>
  import('./pages/shared/SharedConfidentialMapPage').then((m) => ({
    default: m.SharedConfidentialMapPage,
  }))
);
const AdminCodingPage = lazy(() =>
  import('./pages/admin/AdminCodingPage').then((m) => ({ default: m.AdminCodingPage }))
);
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminHomepagePage = lazy(() =>
  import('./pages/admin/AdminHomepagePage').then((m) => ({ default: m.AdminHomepagePage }))
);
const AdminCommunicationsPage = lazy(() =>
  import('./pages/admin/AdminCommunicationsPage').then((m) => ({
    default: m.AdminCommunicationsPage,
  }))
);
const AdminCustomerRequestsPage = lazy(() =>
  import('./pages/admin/AdminCustomerRequestsPage').then((m) => ({
    default: m.AdminCustomerRequestsPage,
  }))
);
const AdminCustomerRequestDetailPage = lazy(() =>
  import('./pages/admin/AdminCustomerRequestDetailPage').then((m) => ({
    default: m.AdminCustomerRequestDetailPage,
  }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminMediaPage = lazy(() =>
  import('./pages/admin/AdminMediaPage').then((m) => ({ default: m.AdminMediaPage }))
);
const AdminPricingPage = lazy(() =>
  import('./pages/admin/AdminPricingPage').then((m) => ({ default: m.AdminPricingPage }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminSecurityPage = lazy(() =>
  import('./pages/admin/AdminSecurityPage').then((m) => ({ default: m.AdminSecurityPage }))
);
const AdminBotsPage = lazy(() =>
  import('./pages/admin/AdminBotsPage').then((m) => ({ default: m.AdminBotsPage }))
);
const AdminSeoPage = lazy(() =>
  import('./pages/admin/AdminSeoPage').then((m) => ({ default: m.AdminSeoPage }))
);
const AdminLogsPage = lazy(() =>
  import('./pages/admin/AdminLogsPage').then((m) => ({ default: m.AdminLogsPage }))
);
const AdminLogCleanupPage = lazy(() =>
  import('./pages/admin/AdminLogCleanupPage').then((m) => ({ default: m.AdminLogCleanupPage }))
);
const AdminChatbotSettingsPage = lazy(() =>
  import('./pages/admin/AdminChatbotSettingsPage').then((m) => ({
    default: m.AdminChatbotSettingsPage,
  }))
);
const AdminSavedLocationsPage = lazy(() =>
  import('./pages/admin/AdminSavedLocationsPage').then((m) => ({
    default: m.AdminSavedLocationsPage,
  }))
);
const AdminMapSettingsPage = lazy(() =>
  import('./pages/admin/AdminMapSettingsPage').then((m) => ({
    default: m.AdminMapSettingsPage,
  }))
);
const AdminUserLoginsPage = lazy(() =>
  import('./pages/admin/AdminUserLoginsPage').then((m) => ({
    default: m.AdminUserLoginsPage,
  }))
);
const AdminAboutContactSettingsPage = lazy(() =>
  import('./pages/admin/AdminAboutContactSettingsPage').then((m) => ({
    default: m.AdminAboutContactSettingsPage,
  }))
);
const AdminSiteContentPage = lazy(() =>
  import('./pages/admin/AdminSiteContentPage').then((m) => ({
    default: m.AdminSiteContentPage,
  }))
);
const AdminExternalConnectionsPage = lazy(() =>
  import('./pages/admin/AdminExternalConnectionsPage').then((m) => ({
    default: m.AdminExternalConnectionsPage,
  }))
);
const AdminMessagesPage = lazy(() =>
  import('./pages/admin/AdminMessagesPage').then((m) => ({
    default: m.AdminMessagesPage,
  }))
);
const AdminVisibilityPage = lazy(() =>
  import('./pages/admin/AdminVisibilityPage').then((m) => ({
    default: m.AdminVisibilityPage,
  }))
);
const AdminAdTemplatesPage = lazy(() =>
  import('./pages/admin/AdminAdTemplatesPage').then((m) => ({
    default: m.AdminAdTemplatesPage,
  }))
);
const AdminPanelLayoutPage = lazy(() =>
  import('./pages/admin/AdminPanelLayoutPage').then((m) => ({
    default: m.AdminPanelLayoutPage,
  }))
);
const AdminDataPurgePage = lazy(() =>
  import('./pages/admin/AdminDataPurgePage').then((m) => ({
    default: m.AdminDataPurgePage,
  }))
);

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#050B16]">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-slate-200 border-t-[#0B1F3A] dark:border-slate-800 dark:border-t-[#C59B27]" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          در حال بارگذاری صفحه...
        </p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <MapConfigProvider>
            <SiteExperienceProvider>
              <CompareProvider>
                <BrowserRouter>
                <ScrollToTop />
                <Suspense fallback={<RouteLoadingFallback />}>
                <Routes>
                  {/* Public Core Routes */}
                  <Route path="/" element={<HomePage />} />
                  <Route path="/properties" element={<PropertiesPage mode="all" />} />
                  <Route path="/properties/special" element={<PropertiesPage mode="special" />} />
                  <Route
                    path="/properties/category/:category"
                    element={<PropertiesPage mode="category" />}
                  />
                  <Route path="/properties/:id" element={<PropertyDetailPage />} />
                  <Route path="/search" element={<PropertiesPage mode="search" />} />
                  <Route path="/chatbot" element={<ChatbotPage />} />

                  {/* Category / Deal Aliases */}
                  <Route path="/categories" element={<CategoryPage />} />
                  <Route path="/categories/:slug" element={<CategoryPage />} />

                  {/* Customer Submission, User Requests & Tools */}
                  <Route path="/submit-ad" element={<SubmitAdPage />} />
                  <Route path="/my-requests" element={<MyRequestsPage />} />
                  <Route path="/tools" element={<ToolsPage />} />
                  <Route path="/tools/calculator" element={<CalculatorToolPage />} />
                  <Route path="/tools/commission" element={<CommissionToolPage />} />

                  {/* Favorites, Compare & Informational Pages */}
                  <Route path="/favorites" element={<FavoritesPage />} />
                  <Route path="/compare" element={<ComparePage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/faq" element={<FaqPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />

                  {/* General Account Authentication Routes */}
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<SignUpPage />} />
                  <Route path="/signup" element={<SignUpPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />

                  {/* 10-Section Admin Panel Routes */}
                  <Route path="/admin/login" element={<AdminLoginPage />} />
                  <Route path="/admin" element={<AdminOverviewPage />} />
                  <Route path="/admin/dashboard" element={<AdminOverviewPage />} />
                  <Route path="/admin/properties" element={<AdminPropertiesPage />} />
                  <Route path="/admin/properties/new" element={<AdminPropertyFormPage />} />
                  <Route path="/admin/properties/:id" element={<AdminPropertyDetailPage />} />
                  <Route path="/admin/properties/:id/edit" element={<AdminPropertyFormPage />} />
                  <Route path="/admin/private-information" element={<AdminConfidentialPage />} />
                  <Route path="/admin/confidential" element={<AdminConfidentialPage />} />
                  <Route path="/shared/confidential-map/:token" element={<SharedConfidentialMapPage />} />
                  <Route path="/admin/categories" element={<AdminCodingPage />} />
                  <Route path="/admin/coding" element={<AdminCodingPage />} />
                  <Route path="/admin/reports" element={<AdminReportsPage />} />
                  <Route path="/admin/homepage" element={<AdminHomepagePage />} />
                  <Route path="/admin/integrations" element={<AdminCommunicationsPage />} />
                  <Route path="/admin/communications" element={<AdminCommunicationsPage />} />
                  <Route
                    path="/admin/external-connections"
                    element={<AdminExternalConnectionsPage />}
                  />
                  <Route
                    path="/admin/telegram-proxies"
                    element={<AdminExternalConnectionsPage />}
                  />
                  <Route path="/admin/bots" element={<AdminBotsPage />} />
                  <Route path="/admin/customer-requests" element={<AdminCustomerRequestsPage />} />
                  <Route
                    path="/admin/customer-requests/:id"
                    element={<AdminCustomerRequestDetailPage />}
                  />
                  <Route path="/admin/settings" element={<AdminSettingsPage />} />
                  <Route path="/admin/users" element={<AdminUsersPage />} />
                  <Route path="/admin/security" element={<AdminSecurityPage />} />

                  {/* Supporting Admin Utility Routes */}
                  <Route path="/admin/chatbot" element={<AdminChatbotSettingsPage />} />
                  <Route path="/admin/map-settings" element={<AdminMapSettingsPage />} />
                  <Route path="/admin/saved-locations" element={<AdminSavedLocationsPage />} />
                  <Route path="/admin/active-areas" element={<AdminActiveAreasPage />} />
                  <Route path="/admin/user-logins" element={<AdminUserLoginsPage />} />
                  <Route path="/admin/registered-users" element={<AdminRegisteredUsersPage />} />
                  <Route
                    path="/admin/about-contact-settings"
                    element={<AdminAboutContactSettingsPage />}
                  />
                  <Route path="/admin/site-content" element={<AdminSiteContentPage />} />
                  <Route path="/admin/media" element={<AdminMediaPage />} />
                  <Route path="/admin/pricing" element={<AdminPricingPage />} />
                  <Route path="/admin/seo" element={<AdminSeoPage />} />
                  <Route path="/admin/logs" element={<AdminLogsPage />} />
                  <Route path="/admin/log-cleanup" element={<AdminLogCleanupPage />} />
                  <Route path="/admin/messages" element={<AdminMessagesPage />} />
                  <Route path="/admin/visibility" element={<AdminVisibilityPage />} />
                  <Route path="/admin/ads" element={<AdminAdTemplatesPage />} />
                  <Route path="/admin/ad-templates" element={<AdminAdTemplatesPage />} />
                  <Route path="/admin/panel-layout" element={<AdminPanelLayoutPage />} />
                  <Route path="/admin/data-purge" element={<AdminDataPurgePage />} />

                  {/* Fallback */}
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </CompareProvider>
          </SiteExperienceProvider>
          </MapConfigProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
