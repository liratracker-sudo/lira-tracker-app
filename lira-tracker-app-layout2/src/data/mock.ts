
import { AppAlert, MaintenanceItem, Rental, Vehicle } from './types';
/** DADOS FICTÍCIOS DE EXEMPLO. Substituir pela API real (src/services/api.ts).
 *  Nenhum nome, placa, endereço ou valor daqui é real. */
export const account = {
  userName: 'Carlos Silva',
  companyName: 'Lira Tracker',
  /** Locações só aparecem se a conta tiver locação habilitada no painel/API. */
  rentalsEnabled: true,
  /** Permissão de bloquear: em produção, validar também no servidor. */
  canBlock: true,
};
export const vehicles: Vehicle[] = [
  { id:'1', model:'Fiat Fiorino', plate:'ABC1D23', type:'Van', status:'andando', speedKmh:62, address:'Av. Paulista, 1000 - São Paulo, SP', updatedAgo:'agora', ignition:true, batteryPercent:78, signal:'Excelente', kmToday:48.7 },
  { id:'2', model:'VW Saveiro Cross', plate:'FGE4H56', type:'Utilitário', status:'parado', speedKmh:0, address:'Rua Vergueiro, 3200 - São Paulo, SP', updatedAgo:'há 8 min', ignition:true, batteryPercent:84, signal:'Bom', kmToday:31.2 },
  { id:'3', model:'Chevrolet Onix', plate:'HIJ7K89', type:'Passeio', status:'desligado', speedKmh:0, address:'Rod. Anhanguera, km 28 - Osasco, SP', updatedAgo:'há 2 h', ignition:false, batteryPercent:66, signal:'Bom', kmToday:12.0 },
  { id:'4', model:'Renault Kangoo', plate:'BRA2E19', type:'Van', status:'andando', speedKmh:48, address:'Av. das Nações, 500 - São Paulo, SP', updatedAgo:'há 4 min', ignition:true, batteryPercent:91, signal:'Excelente', kmToday:57.4 },
  { id:'5', model:'Toyota Hilux', plate:'DEF5G78', type:'Utilitário', status:'parado', speedKmh:0, address:'Av. Interlagos, 1500 - São Paulo, SP', updatedAgo:'há 22 min', ignition:false, batteryPercent:73, signal:'Regular', kmToday:22.8 },
];
export const alerts: AppAlert[] = [
  { id:'1', kind:'velocidade', title:'Excesso de velocidade', vehicle:'Fiat Fiorino • ABC1D23', address:'Av. Paulista, 1000 - São Paulo, SP', time:'09:24', detail:'112 km/h (limite: 80 km/h)', level:'critico' },
  { id:'2', kind:'cerca', title:'Cerca eletrônica', vehicle:'VW Saveiro Cross • FGE4H56', address:'Rua Vergueiro, 3200 - São Paulo, SP', time:'08:47', detail:'Saiu da área permitida', level:'atencao' },
  { id:'3', kind:'ignicao', title:'Ignição ligada', vehicle:'Chevrolet Onix • HIJ7K89', address:'Rod. Anhanguera, km 28 - Osasco, SP', time:'08:15', detail:'Início de operação', level:'ok' },
  { id:'4', kind:'bateria', title:'Bateria baixa', vehicle:'Fiat Fiorino • ABC1D23', address:'Av. Paulista, 1000 - São Paulo, SP', time:'07:38', detail:'12% - verificar bateria', level:'atencao' },
  { id:'5', kind:'risco', title:'Área de risco', vehicle:'Renault Kangoo • BRA2E19', address:'Av. das Nações, 500 - São Paulo, SP', time:'06:52', detail:'Entrou em zona de risco', level:'critico' },
];
export const maintenance: MaintenanceItem[] = [
  { id:'1', name:'Troca de óleo', everyKm:10000, doneAtKm:38260, nextKm:48260, currentKm:48760 },
  { id:'2', name:'Troca de correia', everyKm:60000, doneAtKm:18760, nextKm:78760, currentKm:48760 },
  { id:'3', name:'Troca de relação', everyKm:40000, doneAtKm:28760, nextKm:68760, currentKm:48760 },
  { id:'4', name:'Revisão geral', everyKm:10000, doneAtKm:38760, nextKm:48760, currentKm:48760 },
  { id:'5', name:'Pneus (rodízio)', everyKm:10000, doneAtKm:42760, nextKm:52760, currentKm:48760 },
];
export const rentals: Rental[] = [
  { id:'1', vehicle:'Fiat Fiorino', plate:'ABC1D23', client:'Marcos Oliveira', pickup:'10 de jun, 09:00', dropoff:'17 de jun, 09:00', daysLabel:'Faltam 3 dias', dailyRate:'R$ 180 / diária', late:false },
  { id:'2', vehicle:'VW Saveiro Cross', plate:'FGE4H56', client:'Ana Beatriz Santos', pickup:'08 de jun, 14:30', dropoff:'15 de jun, 14:30', daysLabel:'Falta 1 dia', dailyRate:'R$ 220 / diária', late:false },
  { id:'3', vehicle:'Chevrolet Onix', plate:'HIJ7K89', client:'Roberto Almeida', pickup:'05 de jun, 10:00', dropoff:'12 de jun, 10:00', daysLabel:'2 dias de atraso', dailyRate:'R$ 150 / diária', late:true },
];
/** Fatura de EXEMPLO (mock). Em produção, usar somente faturas reais do financeiro.
 *  Nunca inventar código Pix: se não houver Pix real, esconder o bloco Pix. */
export const invoiceMock = {
  amount: 'R$ 105,00', due: '10/01', plan: '3 veículos', isMock: true,
  pixCopyPaste: 'PIX-DE-EXEMPLO-NAO-USE-EM-PRODUCAO',
  previous: [
    { id:'1', label:'Dezembro', paidAt:'Pago em 10/12', amount:'R$ 105,00' },
    { id:'2', label:'Novembro', paidAt:'Pago em 10/11', amount:'R$ 105,00' },
    { id:'3', label:'Outubro', paidAt:'Pago em 10/10', amount:'R$ 105,00' },
  ],
};
