/**
 * Helpers para formatação de data e hora com fuso horário fixo America/Sao_Paulo
 */

export function formatSaoPauloTime(dateString?: string | null): string {
  if (!dateString) return '--:--';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '--:--';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return '--:--';
  }
}

export function formatSaoPauloDate(dateString?: string | null): string {
  if (!dateString) return '--/--/----';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '--/--/----';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return '--/--/----';
  }
}

export function formatSaoPauloDateTime(dateString?: string | null): string {
  if (!dateString) return '--';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '--';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return '--';
  }
}

export function formatSaoPauloDayMonth(dateString?: string | null): string {
  if (!dateString) return '--/--';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '--/--';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
    }).format(date);
  } catch {
    return '--/--';
  }
}

export function formatDriverSince(since?: string | null): string {
  if (!since) return '';
  const s = String(since).trim();
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  const time = formatSaoPauloTime(s);
  return time !== '--:--' ? time : s;
}

export function formatRentalEnd(expectedEnd?: string | null): string {
  if (!expectedEnd) return '';
  const s = String(expectedEnd).trim();
  if (/^\d{2}\/\d{2}$/.test(s)) return s;
  const dm = formatSaoPauloDayMonth(s);
  return dm !== '--/--' ? dm : s;
}

export function formatRelativeTime(dateString?: string | null): string {
  if (!dateString) return 'há pouco';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'há pouco';

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMinutes < 1) return 'agora';
    if (diffMinutes === 1) return 'há 1 min';
    if (diffMinutes < 60) return `há ${diffMinutes} min`;
    if (diffHours === 1) return 'há 1h';
    if (diffHours < 24) return `há ${diffHours}h`;
    if (diffDays === 1) return 'ontem';
    return `há ${diffDays} dias`;
  } catch {
    return 'há pouco';
  }
}
