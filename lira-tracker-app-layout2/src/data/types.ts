
export type VehicleStatus = 'andando' | 'parado' | 'desligado';
export interface Vehicle { id: string; model: string; plate: string; type: string; status: VehicleStatus;
  speedKmh: number; address: string; updatedAgo: string; ignition: boolean; batteryPercent: number;
  signal: string; kmToday: number; }
export interface AppAlert { id: string; kind: string; title: string; vehicle: string; address: string; time: string; detail: string; level: 'critico'|'atencao'|'ok'; }
export interface MaintenanceItem { id: string; name: string; everyKm: number; doneAtKm: number; nextKm: number; currentKm: number; }
export interface Rental { id: string; vehicle: string; plate: string; client: string; pickup: string; dropoff: string; daysLabel: string; dailyRate: string; late: boolean; }
export type ScreenName = 'login'|'inicio'|'veiculos'|'detalhe'|'mapa'|'fatura'|'alertas'|'ajustes'|'manutencao'|'locacoes'|'perfil';
