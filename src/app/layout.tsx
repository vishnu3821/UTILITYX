import type { Metadata, Viewport } from 'next';
import './globals.css';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import MaintenanceGate from '@/components/layout/MaintenanceGate';
import MobileBottomNav from '@/components/layout/MobileBottomNav';
import AnnouncementBanner from '@/components/layout/AnnouncementBanner';
import ActionToast from '@/components/ui/ActionToast';
import PWARegister from '@/components/PWARegister';
import { getCurrentUser } from '@/lib/server/auth';
import { getSetting } from '@/lib/server/db';
import { TOOLS } from '@/lib/tools/registry';

export const metadata: Metadata = {
  title: {
    default: 'UTILITYX — One Platform. Every Tool. Zero Cost.',
    template: '%s · UTILITYX',
  },
  description:
    'UTILITYX is a free all-in-one platform with 150+ real online tools: PDF, images, video, audio, text, AI, calculators, developer utilities, security, education, finance and more.',
  applicationName: 'UTILITYX',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
  keywords: ['online tools', 'free tools', 'pdf tools', 'image tools', 'calculators', 'converters', 'utilityx'],
  openGraph: {
    title: 'UTILITYX — One Platform. Every Tool. Zero Cost.',
    description: '150+ free, real online tools for PDF, images, video, text, AI, finance and more.',
    type: 'website',
    siteName: 'UTILITYX',
  },
  twitter: { card: 'summary_large_image', title: 'UTILITYX — One Platform. Every Tool. Zero Cost.' },
};

export const viewport: Viewport = {
  themeColor: '#2563EB',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [user, maintenanceFlag, siteName, announcement] = await Promise.all([
    getCurrentUser(),
    getSetting('maintenance_mode', 'false'),
    getSetting('site_name', 'UTILITYX'),
    getSetting('announcement_text', ''),
  ]);
  const maintenanceMode = maintenanceFlag === 'true';
  const searchIndex = TOOLS.map((t) => ({ slug: t.slug, name: t.name, category: t.category, description: t.description, icon: t.icon }));
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col pb-16 md:pb-0">
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('utilityx_theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-100 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">
          Skip to main content
        </a>
        {announcement && !maintenanceMode && <AnnouncementBanner text={announcement} />}
        <Navbar user={user} tools={searchIndex} />
        <main id="main" className="flex-1">
          <MaintenanceGate enabled={maintenanceMode} isAdmin={user?.role === 'admin'} siteName={siteName}>
            {children}
          </MaintenanceGate>
        </main>
        <Footer />
        <MobileBottomNav user={user} />
        <ActionToast />
        <PWARegister />
      </body>
    </html>
  );
}
