import React, { useMemo } from 'react';
import { usePathname } from 'expo-router';
import { AppShell } from '../../ui/AppShell';
import { ScreenName } from '../../ui/types';

export default function TabsLayout() {
  const pathname = usePathname();

  const initialScreen = useMemo<ScreenName>(() => {
    if (pathname?.includes('/maintenance')) return 'manutencao';
    if (pathname?.includes('/invoices')) return 'fatura';
    if (pathname?.includes('/rentals')) return 'locacoes';
    if (pathname?.includes('/settings')) return 'ajustes';
    return 'inicio';
  }, [pathname]);

  return <AppShell initialScreen={initialScreen} />;
}
