'use client';

import { AppShell } from '@/components/AppShell';
import { NotFoundMessage } from '@/components/NotFoundMessage';

export default function NotFound() {
  return <AppShell><NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/></AppShell>;
}
