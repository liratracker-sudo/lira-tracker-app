
/**
 * Camada de API preparada para a plataforma (FleetMap).
 * - Base configurável, SEM credenciais no código.
 * - Token deve vir do login e ficar em armazenamento seguro do aparelho
 *   (expo-secure-store em produção), nunca fixo no fonte.
 * - Mapa padrão: Mapbox. Sem token no código; a camada visual atual é um
 *   mock substituível (src/components/MapMock.tsx). Ao ligar o Mapbox,
 *   ler o token de variável de ambiente EAS (EXPO_PUBLIC_MAPBOX_TOKEN)
 *   restrito ao app, e manter os pins como Pressable acima do mapa.
 */
export const API_BASE_URL = 'https://maps.liratracker.com.br';

export interface ApiClient { token: string | null; }
export const apiClient: ApiClient = { token: null };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(apiClient.token ? { Authorization: `Bearer ${apiClient.token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`API ${res.status} em ${path}`);
  return (await res.json()) as T;
}

export const api = {
  // Ajustar os caminhos conforme a API v1 real da plataforma.
  login: (email: string, password: string) =>
    request<{ token: string }>('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  vehicles: () => request<unknown[]>('/api/v1/vehicles'),
  alerts: () => request<unknown[]>('/api/v1/alerts'),
  invoices: () => request<unknown[]>('/api/v1/invoices'),
  maintenance: (vehicleId: string) => request<unknown[]>(`/api/v1/vehicles/${vehicleId}/maintenance`),
  rentals: () => request<unknown[]>('/api/v1/rentals'),
  /** Bloqueio: só chamar após confirmação na tela (modelo/placa) e com
   *  permissão validada no servidor. Nunca automático, nunca em movimento. */
  blockVehicle: (vehicleId: string, reason: string) =>
    request(`/api/v1/vehicles/${vehicleId}/block`, { method: 'POST', body: JSON.stringify({ confirm: true, reason }) }),
  unblockVehicle: (vehicleId: string, reason: string) =>
    request(`/api/v1/vehicles/${vehicleId}/unblock`, { method: 'POST', body: JSON.stringify({ confirm: true, reason }) }),
};
