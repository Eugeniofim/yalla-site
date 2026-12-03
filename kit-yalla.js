/* =====================================================
   O KIT DA VIAGEM (27/10/2026)

   Quem compra recebe UM link (ou PDF) com a viagem inteira — "Sua viagem com
   a Yalla Experiences": todos os serviços em ordem de data, cada um com o
   código, data e hora, ponto de encontro (com mapa), o guia ou motorista
   escalado, voo e trajeto do transfer, o programa, incluso e não incluso, o
   que saber no dia, o pagamento (pago, falta, o botão do link seguro quando o
   valor bate) e "pôr na minha agenda". Depois: os textos do voucher dela (aba
   Voucher, sem repetir), as dicas de Dubai (ela edita), descontos para o
   cliente (se ela escrever) e o contato.

   Construído EM CIMA do que existe (o voucher do painel continua): as reservas
   confirmadas do cliente (chave = e-mail, WhatsApp ou nome — a mesma do
   Clientes) e as do mesmo cadastro; ponto de encontro dos Pontos; o guia da
   Equipe; os valores NA MOEDA DE CADA RESERVA (US$ nos tours da planilha).

   O formato é o v1 do contrato (KIT-CONTRATO.md, igual em todos os apps e no
   servidor). Campos a mais, opcionais (o desenho tolera a falta):
   servico.voo/origem/destino/veiculo, servico.mapa, servico.encontroObs,
   servico.moeda, servico.links [{nome, url}] (os vouchers e documentos que ela guarda no
   serviço); kit.blocos [{titulo, texto}], kit.moeda, kit.base (a cidade que ela
   escreveu no kit; sem ela, o desenho descobre pelo hotel e pelo ponto de encontro).
   Nunca vai o e-mail nem o telefone DO CLIENTE (a página é pública).

   O LINK CURTO E SEMPRE ATUALIZADO (#/k/<código>): o kit fica numa tabela só
   dele na sala (yalla.kits — LIGAR-KIT-YALLA.sql). O cliente lê UM kit pelo
   código (função yalla.kit), nunca a tabela; só a dona grava. Mudou a hora, o
   guia ou um pagamento → o app republica sozinho e o cliente vê no mesmo link.
   Sem a tabela (ou sem login), cai no link COMPRIDO (#/kt/…): funciona, mas não
   se atualiza. O e-mail de confirmação do servidor (função avisos) procura o
   código em itens 'privado' → 'kits'.

   Kit.dados(chave) · Kit.link(chave) → url · Kit.mensagem(chave) → texto
   Kit.abrir(chave) · Kit.urlConhecida(chave) · Kit.daReserva(b) → chave
   ===================================================== */
'use strict';

/* dicas curtas e seguras (só o que é certo); ela troca no painel do kit */
const KIT_DICAS_PADRAO = [
  'Emergência nos Emirados: 999 (polícia) e 998 (ambulância).',
  'A moeda é o dirham (AED). Cartão é aceito em quase todo lugar.',
  'Tomadas: padrão britânico, de três pinos retangulares. Leve um adaptador.',
  'Em mesquitas, use roupa que cubra ombros e joelhos; na Grande Mesquita de Abu Dhabi as mulheres também cobrem o cabelo.',
  'No metrô de Dubai é proibido comer e beber.',
  'O sol e o calor são fortes: leve água, protetor solar e óculos escuros.',
];
const kitDicas = () => (Array.isArray(DB.settings.kitDicas) ? DB.settings.kitDicas : KIT_DICAS_PADRAO).map(x => String(x || '').trim()).filter(Boolean);
/* descontos para o cliente (lojas, restaurantes…): ela escreve, uma linha por parceiro "Nome | 10 | como usar".
   Os parceiros e fornecedores do app são de quem ela compra/indica, não lojas com desconto para o cliente. */
const kitParceiros = () => (Array.isArray(DB.settings.kitParceiros) ? DB.settings.kitParceiros : [])
  .filter(p => p && String(p.nome || '').trim()).map(p => ({ nome: String(p.nome).trim(), desconto: Math.max(0, Math.min(100, +p.desconto || 0)), ...(p.como ? { como: String(p.como).trim() } : {}) })).slice(0, 12);
const kitParcTexto = () => kitParceiros().map(p => [p.nome, p.desconto || '', p.como || ''].join(' | ').replace(/( \| )+$/, '')).join('\n');
function kitParcLe(txt) {
  return String(txt || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [nome, d, ...como] = l.split('|').map(s => s.trim());
    return { nome, desconto: Math.max(0, Math.min(100, +String(d || '').replace(/[^\d.,]/g, '').replace(',', '.') || 0)), como: como.join(' | ') };
  }).filter(p => p.nome).slice(0, 12);
}
const kitChaveDe = (b) => String((b && (b.email || b.whats || b.name)) || '').toLowerCase();
const kitPrim = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const kitDig = (w) => String(w || '').replace(/\D/g, '');
const kitPt = (a) => !a ? '' : typeof a === 'string' ? a : (a.pt || a.en || '');
const kitLista = (a) => (a && !Array.isArray(a) && (a.pt || a.en) ? (a.pt || a.en) : Array.isArray(a) ? a : []).map(s => String(s || '').trim()).filter(Boolean);
/* um parágrafo vira itens de lista (uma frase por item) */
const kitFrases = (t) => String(t || '').replace(/([.!?])\s+(?=[A-ZÀ-Ú"“(])/g, '$1\n').split('\n').map(s => s.trim()).filter(Boolean);
/* o endereço oficial dela (o link vai para o cliente — nunca o endereço antigo nem o de teste) */
const kitBase = () => /guia\.eugeniofim\.com\/yalla\/|yallaexperiences\.com/.test(location.href) ? 'https://yallaexperiences.com/' : Publico.base();
function kitData(iso, opts) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
  return new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', Object.assign({ weekday: 'long', day: 'numeric', month: 'long' }, opts || {}));
}
const kitCap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
function kitPeriodo(sv) {
  if (!sv.length) return '';
  const a = sv[0].data, b = sv[sv.length - 1].data;
  const f = (iso, ano) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', Object.assign({ day: 'numeric', month: 'long' }, ano ? { year: 'numeric' } : {}));
  return a === b ? f(a, true) : f(a, false) + ' a ' + f(b, true);
}
/* a cidade onde o cliente fica (05/11/2026, a Milla: cliente hospedada em Abu Dhabi e o kit abria
   com "Dubai" e "Sua base em Dubai"). Ordem: o que ela escreveu no kit (kit.base) > a cidade do
   hotel > a do ponto de encontro dos passeios > "saindo de X" no nome > a base do app. */
const KIT_CIDADES = [['Abu Dhabi', /abu\s*dh?abi/i], ['Dubai', /dub[aá]i/i], ['Sharjah', /sharjah?/i], ['Ras Al Khaimah', /ras\s*al\s*khaimah/i],
  ['Ajman', /ajman/i], ['Fujairah', /fujairah/i], ['Al Ain', /\bal\s*ain\b/i], ['Umm Al Quwain', /umm\s*al\s*quwain/i]];
/* a primeira cidade que aparece no texto ("de Dubai para Abu Dhabi" = Dubai) */
function kitCidadeEm(txt) {
  const t = String(txt || ''); let melhor = '', pos = Infinity;
  for (const [nome, re] of KIT_CIDADES) { const m = t.match(re); if (m && m.index < pos) { pos = m.index; melhor = nome; } }
  return melhor;
}
const KIT_SAINDO = /(?:saindo|partindo|sa[ií]da)\s+de\s+([^)–—,;]+)|\bfrom\s+([^)–—,;]+)/i;
function kitBaseAuto(sv) {
  sv = Array.isArray(sv) ? sv : [];
  const h = kitCidadeEm((sv.find(s => s.hotel) || {}).hotel); if (h) return h;
  const conta = {};
  for (const s of sv) {
    if (s.tipo === 'transfer') continue;
    const m = String(s.nome || '').match(KIT_SAINDO);
    const c = kitCidadeEm(s.encontro) || kitCidadeEm(s.encontroObs) || (m ? kitCidadeEm(m[1] || m[2]) : '');
    if (c) conta[c] = (conta[c] || 0) + 1;
  }
  return Object.keys(conta).sort((a, b) => conta[b] - conta[a])[0] || '';
}
/* o que ela ajustou à mão neste kit (cidade e hotel), junto do código do link curto */
const kitAjuste = (chave) => (DB.privado && DB.privado.kits && DB.privado.kits[chave]) || {};

/* as reservas do cliente que entram no kit: as que estão por vir (e as de ontem); se a viagem já passou, as 3 últimas */
const kitVale = (b) => b && (b.status || 'confirmed') === 'confirmed' && !b.apagado;
function kitReservas(chave) {
  const base = DB.bookings.filter(b => kitVale(b) && kitChaveDe(b) === chave);
  const ids = new Set(base.map(b => b.clienteId).filter(Boolean));
  const todas = DB.bookings.filter(b => kitVale(b) && (kitChaveDe(b) === chave || (b.clienteId && ids.has(b.clienteId))))
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const desde = addDays(isoToday(), -1), vivas = todas.filter(b => b.date >= desde);
  return vivas.length ? vivas : todas.slice(-3);
}
/* a hospedagem: o destino do transfer de chegada (ou a saída do transfer de partida) */
const KIT_NAO_HOTEL = /\b(dxb|dwc|auh|shj)\b|aeroport|airport|\bporto\b|port rashid|cruise|navio|cruzeiro|^centro$/i;
function kitHotel(bs) {
  const trf = (x) => typeof ehTransfer === 'function' && ehTransfer(x);
  for (const x of bs) if (trf(x) && voucherTipoTransfer(x) !== 'partida' && String(x.destino || '').trim() && !KIT_NAO_HOTEL.test(String(x.destino).trim())) return String(x.destino).trim();
  for (const x of bs) if (trf(x) && voucherTipoTransfer(x) === 'partida' && String(x.origem || '').trim() && !KIT_NAO_HOTEL.test(String(x.origem).trim())) return String(x.origem).trim();
  return '';
}
/* o hotel da ficha: o que ela escreveu; em branco, o do orçamento da viagem (oyViagemDe, orcamento-yalla.js) */
function kitHotelFicha(c) {
  if (!c) return '';
  const v = typeof oyViagemDe === 'function' ? oyViagemDe(c) : (c.viagem || {});
  return String(v.hotel || '').trim();
}
function kitDurMin(x, trf) {
  if (trf) return 60;
  const m = String((x && x.duration) || '').match(/(\d+)\s*h(?:\s*(\d{1,2}))?/i);
  return m ? (+m[1]) * 60 + (+m[2] || 0) : 120;
}
/* o que saber no dia: as dicas do passeio (editor do passeio) ou as do tipo; no transfer de chegada, as do motorista */
function kitLevar(b, x, trf) {
  if (typeof DICAS_PADRAO === 'undefined') return [];
  if (trf) return voucherTipoTransfer(b) === 'aeroporto' && DICAS_PADRAO.transfer ? kitFrases(DICAS_PADRAO.transfer) : [];
  const d = x && x.dicas && kitPt(x.dicas);
  if (String(d || '').trim()) return kitFrases(d).slice(0, 8);
  for (const [re, txt] of ((typeof CONTEUDO !== 'undefined' ? CONTEUDO : {}).dicasEspeciais || []))
    if (x && re.test((x.id || '') + ' ' + kitPt(x.name))) return kitFrases(txt + ' ' + (DICAS_PADRAO[x.type] || DICAS_PADRAO.walk)).slice(0, 8);
  return kitFrases((x && DICAS_PADRAO[x.type]) || DICAS_PADRAO.walk);
}
const kitFoto = (p) => /^data:/i.test(String(p || '')) ? '' : String(p || '');
/* o link seguro de pagamento (glinpay) do passeio ou da opção escolhida: só vira botão quando o valor do
   link é exatamente o que falta (o link é de um valor fixo; para outro valor, ela manda o certo) */
function kitLinkPagar(b, x) {
  const op = Array.isArray(x.opcoes) && x.opcoes.length ? (x.opcoes[+b.opcao || 0] || x.opcoes[0]) : null;
  const u = String((op && op.link) || x.linkPagamento || '').trim();
  return /^https:\/\//i.test(u) ? u : '';
}
function kitPagamento(b, x, s) {
  s.pago = Bookings.paid(b); s.restante = Bookings.due(b);
  if (!(s.restante > 0)) return;
  if (Op.restoPara(b) === 'prestador') { s.noDia = true; return; }
  s.vence = Bookings.dueDate(b);
  const u = kitLinkPagar(b, x), m = u.match(/([A-Z]{3})\s*(\d+(?:\.\d+)?)\/?$/);
  if (m && Math.abs(+m[2] - s.restante) < 0.01 && (!s.moeda || m[1] === s.moeda)) { s.pagarUrl = u; s.pagarValor = s.restante; }
}
/* os links que ela guarda no serviço ("Ingressos, QR codes e links": o voucher do hotel, o PDF do
   ingresso…). Pergunta da Milla (27/11/2026): "onde o cliente acessa o voucher que foi salvo? Não vi
   quando abre o kit viagem" — o voucher de um serviço só já mostrava; o kit não levava. Só http(s). */
function kitLinks(b) {
  return ((b && b.links) || []).filter(l => l && /^https?:\/\//i.test(String(l.url || '').trim()))
    .map(l => ({ nome: String(l.nome || '').trim().slice(0, 80) || 'Documento', url: String(l.url).trim() })).slice(0, 12);
}
function kitServico(b, hotel) {
  const x = Tours.get(b.tourId) || {};
  const trf = typeof ehTransfer === 'function' && ehTransfer(b);
  /* transfer da partida: o motorista busca no hotel — o ponto padrão do transfer (o desembarque no aeroporto) não vale; só o que ela escolheu nesta reserva */
  const partida = trf && typeof voucherTipoTransfer === 'function' && voucherTipoTransfer(b) === 'partida';
  const pt = partida ? (b.pontoId && typeof Pontos !== 'undefined' ? Pontos.get(b.pontoId) : null) : (typeof pontoDoServico === 'function' ? pontoDoServico(b) : null);
  const encontro = pt ? pt.nome + (pt.endereco ? ' — ' + pt.endereco : '') : (String(b.origem || '').trim() || kitPt(x.meeting) || (trf ? 'As instruções de encontro chegam pelo WhatsApp' : ''));
  const pres = b.prestadorId && typeof Equipe !== 'undefined' ? Equipe.get(b.prestadorId) : null;
  const s = {
    code: b.code, nome: b.servicoTxt || (kitPt(x.name) + (b.opcaoNome ? ' – ' + b.opcaoNome : '')) || 'Serviço', tipo: trf ? 'transfer' : (x.type || ''),
    data: b.date, hora: b.time || '', pessoas: +b.pax || 1, duracao: trf ? '' : (x.duration || ''), durMin: kitDurMin(x, trf),
    encontro, hotel: trf ? '' : hotel, guia: pres ? pres.nome : '', foto: kitFoto(x.photo),
    resumo: kitPt(x.tagline),
    paradas: (x.stops || []).map(p => ({ n: kitPt(p.n), d: kitPt(p.d) })).filter(p => p.n).slice(0, 12),
    inclui: kitLista(x.includes), naoInclui: kitLista(x.notIncludes), levar: kitLevar(b, x, trf),
    pago: 0, restante: 0, total: Math.max(0, +b.total || 0), cancel: kitPt(x.cancel),
  };
  const moeda = b.moeda || x.moeda || ''; if (moeda) s.moeda = moeda;
  kitPagamento(b, x, s);
  const lk = kitLinks(b); if (lk.length) s.links = lk;
  /* a observação do serviço (01/12/2026, a Yalla: "observações adicionadas à ficha não estão refletindo no kit viagem"):
     o que ela escreve em Observação na reserva ("até 8 horas de tour", "inclui fura-fila") vai para o cliente */
  const obs = String(b.obsOp || '').trim(); if (obs && !(typeof OY_OBS_INTERNA !== 'undefined' && OY_OBS_INTERNA.test(obs))) s.obs = obs.slice(0, 1500);   /* lembrete do app para ela ("Sem preço na tabela…") não vai para o cliente */
  if (trf) { for (const k of ['voo', 'origem', 'destino', 'veiculo']) if (String(b[k] || '').trim()) s[k] = String(b[k]).trim(); }
  if (pt) { const m = typeof linkMapa === 'function' ? linkMapa(pt) : ''; if (m) s.mapa = m; if (String(pt.instrucoes || '').trim()) s.encontroObs = String(pt.instrucoes).trim(); }
  else if (trf && voucherTipoTransfer(b) === 'partida' && s.origem && !KIT_NAO_HOTEL.test(s.origem)) s.mapa = mapLink(s.origem);
  return s;
}
/* os textos do voucher da viagem, na ordem da aba Voucher e sem repetir (os mesmos do voucher do painel) */
function kitBloco(t) {
  const l = String(t).split('\n'), p = (l[0] || '').trim();
  const titulo = p && p.length < 70 && p === p.toUpperCase() && /[A-ZÀ-Ú]/.test(p);
  return titulo ? { titulo: p, texto: l.slice(1).join('\n').trim() } : { titulo: '', texto: String(t).trim() };
}
function kitBlocos(bs) {
  if (typeof voucherBlocosDe !== 'function' || typeof voucherBlocoTxt !== 'function' || typeof VOUCHER_BLOCOS_META === 'undefined') return [];
  const tem = new Set(); for (const b of bs) for (const k of voucherBlocosDe(b)) tem.add(k);
  return VOUCHER_BLOCOS_META.map(m => m.k).filter(k => tem.has(k) && k !== 'fechamento').concat(tem.has('fechamento') ? ['fechamento'] : [])
    .map(k => voucherBlocoTxt(k)).filter(t => String(t || '').trim()).map(kitBloco);
}
/* o kit inteiro (é ISTO que vai para o cliente: sem e-mail nem telefone dele) */
async function kitDados(chave) {
  const bs = kitReservas(chave); if (!bs.length) return null;
  const c = bs[0].clienteId && typeof Cadastro !== 'undefined' ? Cadastro.get(bs[0].clienteId) : null;
  const aj = kitAjuste(chave);
  /* o hotel: o que ela escreveu no kit > o do transfer > o da ficha do cliente > o do orçamento (02/12/2026) */
  const hotel = String(aj.hotel || '').trim() || kitHotel(bs) || kitHotelFicha(c);
  const sv = bs.map(b => kitServico(b, hotel));
  const st = DB.settings;
  const d = { v: 1, nome: (c && c.nome) || bs[0].name || '', periodo: kitPeriodo(sv), servicos: sv, dicas: kitDicas(), parceiros: kitParceiros(),
    brindes: [], roteiro: '', whats: kitDig(st.whats), email: (typeof GUIA_CFG !== 'undefined' && GUIA_CFG.email) || '',
    insta: String(st.insta || '').replace(/^@/, ''), negocio: guiaNegocio(), gerado: new Date().toISOString(),
    /* a política DELA vai dentro do link: o cliente abre num aparelho que ainda não leu os ajustes dela (29/10/2026) */
    politica: String((DB.settings && DB.settings.propPolitica) || '') };
  if (String(aj.base || '').trim()) d.base = String(aj.base).trim();
  const blocos = kitBlocos(bs); if (blocos.length) d.blocos = blocos;
  const ms = [...new Set(sv.map(s => s.moeda || ''))]; if (ms.length === 1 && ms[0]) d.moeda = ms[0];
  /* o total da viagem (uma moeda só); no "SÓ O TOTAL" (13/11/2026, pedido da Yalla: "mostrar só o valor total") o link do
     cliente nem leva o valor de cada serviço — sai do kit, do PDF e do e-mail */
  if (ms.length === 1) {
    const soma = (k) => Math.round(sv.reduce((a, s) => a + (+s[k] || 0), 0) * 100) / 100;
    d.totais = { total: soma('total'), pago: soma('pago'), falta: soma('restante'), moeda: ms[0] || '' };
    if (kitSoTotal(chave)) { d.soTotal = true; sv.forEach(s => { for (const k of ['total', 'pago', 'restante', 'pagarUrl', 'pagarValor', 'vence', 'diaValor', 'noDia']) delete s[k]; }); }
  }
  return d;
}
/* cada serviço com o seu valor (padrão) ou só o total: a escolha deste kit; sem escolha, a última que ela fez */
function kitSoTotal(chave) { const a = kitAjuste(chave); return typeof a.soTotal === 'boolean' ? a.soTotal : !!(DB.settings && DB.settings.kitSoTotal); }
/* RESERVA POR CLIENTE: a reserva da viagem vai num e-mail só (Ajustes → Avisos) */
const kitPorCliente = () => !!(DB.settings && DB.settings.reservaPorCliente === true);
/* o do link comprido: sem as descrições das paradas (link menor) */
function kitEnxuto(d) {
  const o = JSON.parse(JSON.stringify(d));
  o.servicos.forEach(s => { s.paradas = s.paradas.map(p => ({ n: p.n })); });
  delete o.roteiro; return o;
}

/* ---------- o link: curto (tabela) ou comprido (dentro do link) ---------- */
/* o código fica num lugar privado que sincroniza (itens 'privado' → 'kits'), o mesmo desenho dos outros apps */
function kitTokens() { DB.privado = DB.privado || {}; if (!DB.privado.kits || typeof DB.privado.kits !== 'object') DB.privado.kits = {}; return DB.privado.kits; }
function kitNovoToken() {
  const A = 'ACDEFGHJKMNPQRTUVWXYabcdefghjkmnpqrstuvwxyz34679', u = new Uint8Array(10);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(u) : u.forEach((_, i) => { u[i] = Math.random() * 256; });
  return [...u].map(n => A[n % A.length]).join('');
}
const kitPodeNuvem = () => typeof temNuvem === 'function' && temNuvem() && typeof isLoggedIn === 'function' && isLoggedIn() && !Kit.semTabela;
async function kitPublica(chave, dados) {
  if (!kitPodeNuvem()) return false;
  const T = kitTokens(); let t = T[chave];
  /* o objeto pode já existir sem código (ela ajustou a cidade antes de mandar): guarda o ajuste */
  if (!t || !t.token) { t = T[chave] = Object.assign(t || {}, { token: kitNovoToken(), criado: new Date().toISOString() }); save(); }
  try {
    const r = await supaFetch('kits', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ token: t.token, dados, atualizado_em: new Date().toISOString() }) });
    if (r.status === 404 || r.status === 400) { const j = await r.json().catch(() => ({})); if (/kits|relation|schema cache|PGRST205/i.test(JSON.stringify(j))) Kit.semTabela = true; return false; }
    if (!r.ok && r.status !== 201 && r.status !== 204) return false;
    if (!t.publicado) { t.publicado = new Date().toISOString(); save(); }
    return true;
  } catch (e) { return false; }
}
const Kit = {
  semTabela: false,
  dados: kitDados,
  daReserva: kitChaveDe,
  async link(chave) {
    const d = await kitDados(chave); if (!d) throw new Error('esse cliente ainda não tem reserva confirmada');
    if (await kitPublica(chave, d)) return kitBase() + '#/k/' + kitTokens()[chave].token;
    return kitBase() + '#/kt/' + await Publico.codifica(kitEnxuto(d));
  },
  urlConhecida(chave) { const t = (DB.privado && DB.privado.kits && DB.privado.kits[chave]) || null; return t && t.publicado ? kitBase() + '#/k/' + t.token : ''; },
  curto(chave) { return !!this.urlConhecida(chave); },
  async mensagem(chave, url) {
    const d = await kitDados(chave); if (!d) throw new Error('esse cliente ainda não tem reserva confirmada');
    url = url || await this.link(chave);
    const n = d.servicos.length;
    return `Oi, ${kitPrim(d.nome)}! Tudo bem? 😊 Aqui está o kit da sua viagem com a ${d.negocio}: ${n > 1 ? 'os ' + n + ' serviços' : 'o seu serviço'}, os horários, os pontos de encontro e tudo o que você precisa saber, numa página só.\n${url}\n\nGuarde no celular. Qualquer dúvida, me chama aqui!`;
  },
  abrir(chave) { if (!chave) return; const h = location.hash.slice(1); if (h && !/^\/adm\/kit\//.test(h)) Kit._volta = h; go('/adm/kit/' + encodeURIComponent(chave)); },
  /* publica JÁ e espera o código subir para o banco (o e-mail de confirmação procura o link curto lá) */
  async publicarJa(chave) {
    const url = await this.link(chave);
    try { if (typeof itEnfileirar === 'function') { itEnfileirar(); await itEnviarFila(); } } catch (e) {}
    return url;
  },
  /* A RESERVA DA VIAGEM NUM E-MAIL SÓ (13/11/2026): o kit sobe e o servidor (função avisos, com o login dela)
     monta o e-mail com o que está no kit publicado — nada do corpo do pedido vira conteúdo */
  async mandarEmail(chave, para) {
    if (!kitPodeNuvem()) throw new Error('Para mandar o e-mail, entre no painel com internet');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Sem internet agora: o e-mail não saiu');
    await this.publicarJa(chave);
    const t = kitTokens()[chave];
    if (!t || !t.token || !t.publicado) throw new Error('O kit não subiu: confira a internet e tente de novo');
    if (typeof authVencida === 'function' && authVencida() && typeof authEnsure === 'function') { try { await authEnsure(); } catch (e) {} }
    const sala = (typeof APP_CONFIG !== 'undefined' && APP_CONFIG.sala) || '';
    let r, j = {};
    try {
      r = await fetch(SUPA_URL + '/functions/v1/avisos', { method: 'POST', headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ sala, evento: 'viagem', kit: t.token, para }) });
      j = await r.json().catch(() => ({}));
    } catch (e) { throw new Error('A conexão falhou: o e-mail não saiu'); }
    if (!r.ok || !j.ok) throw new Error(r.status === 401 ? 'O login venceu: saia e entre de novo no painel' : (j.erro ? 'O e-mail não saiu: ' + j.erro : 'O e-mail não saiu (' + r.status + ')'));
    t.email = { em: new Date().toISOString(), para }; save();
    return j;
  },
  _junto: {},
  emailJunto(chave, para, marcadas) {
    const J = this._junto[chave] = this._junto[chave] || { ids: [] };
    if (para) J.para = para; (marcadas || []).forEach(id => J.ids.push(id));
    clearTimeout(J.t);
    J.t = setTimeout(() => { delete this._junto[chave];
      if (!J.para) return;
      this.mandarEmail(chave, J.para).then(() => toast('✉️ Reserva da viagem mandada para ' + J.para))
        .catch((e) => { toast('A reserva por e-mail não saiu: ' + e.message);
          /* não saiu: as reservas voltam a "não avisado" (o botão aparece de novo) */
          for (const id of J.ids) { const b = Bookings.get(id); if (b && b.clienteConfirmado && b.clienteConfirmado.viagem) { delete b.clienteConfirmado; try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (x) {} if (typeof cloudUpdateBooking === 'function') cloudUpdateBooking(b); } }
          if (typeof route === 'function') route(); });
    }, 1200);
  },
  /* republica os kits já mandados quando a reserva muda (hora, guia, pagamento) */
  _fila: new Set(), _t: null,
  agendar(chave) {
    if (!chave || !(DB.privado && DB.privado.kits && DB.privado.kits[chave])) return;
    this._fila.add(chave); clearTimeout(this._t);
    this._t = setTimeout(async () => { const l = [...this._fila]; this._fila.clear(); for (const c of l) { try { const d = await kitDados(c); if (d) await kitPublica(c, d); } catch (e) {} } }, 2500);
  },
  /* a reserva pode estar no kit de outra chave (mesmo cadastro, contato diferente) */
  agendarReserva(b) {
    if (!b) return;
    this.agendar(kitChaveDe(b));
    const T = (DB.privado && DB.privado.kits) || {};
    for (const k of Object.keys(T)) if (k !== kitChaveDe(b) && kitReservas(k).some(x => x.id === b.id)) this.agendar(k);
  },
};
window.Kit = Kit;

/* ---------- a agenda do cliente (.ics e Google) ---------- */
const kitHm = (h) => typeof horaInicio === 'function' ? horaInicio(h) : (String(h || '').match(/\d{1,2}:\d{2}/) || ['09:00'])[0];
function kitSoma(hm, min) { const [h, m] = kitHm(hm).split(':').map(Number); const t = Math.min(1439, h * 60 + m + (min || 120)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
function kitGoogle(s, d) {
  const z = (iso, hm) => iso.replace(/-/g, '') + 'T' + kitHm(hm).replace(':', '') + '00';
  const datas = s.hora ? z(s.data, s.hora) + '/' + z(s.data, kitSoma(s.hora, s.durMin)) : s.data.replace(/-/g, '') + '/' + addDays(s.data, 1).replace(/-/g, '');
  const p = new URLSearchParams({ action: 'TEMPLATE', text: s.nome + ' · ' + (d.negocio || ''), dates: datas, ctz: 'Asia/Dubai',
    location: s.encontro || s.hotel || '', details: `Código ${s.code}${d.whats ? ' · WhatsApp +' + d.whats : ''}` });
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}
function kitIcs(d) {
  const z = (iso, hm) => iso.replace(/-/g, '') + 'T' + kitHm(hm).replace(':', '') + '00';
  const e = (s) => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const ev = d.servicos.map(s => ['BEGIN:VEVENT', 'UID:' + s.code + '@yallaexperiences.com', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
    s.hora ? 'DTSTART;TZID=Asia/Dubai:' + z(s.data, s.hora) : 'DTSTART;VALUE=DATE:' + s.data.replace(/-/g, ''),
    s.hora ? 'DTEND;TZID=Asia/Dubai:' + z(s.data, kitSoma(s.hora, s.durMin)) : 'DTEND;VALUE=DATE:' + addDays(s.data, 1).replace(/-/g, ''),
    'SUMMARY:' + e(s.nome + ' · ' + d.negocio), 'LOCATION:' + e(s.encontro || s.hotel || ''), 'DESCRIPTION:' + e('Código ' + s.code + (s.voo ? ' · voo/trem ' + s.voo : '')),
    'BEGIN:VALARM', 'TRIGGER:-PT12H', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(s.nome), 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + (d.negocio || 'Kit') + '//Kit//PT', ...ev, 'END:VCALENDAR'].join('\r\n');
}
function kitBaixaIcs(d) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([kitIcs(d)], { type: 'text/calendar' }));
  a.download = 'viagem-' + (kitPrim(d.nome) || 'dubai').toLowerCase() + '.ics'; document.body.appendChild(a); a.click(); a.remove();
}
/* o mapa: o link do ponto; sem ele, a busca pelo lugar (se for um lugar, não "combinado pelo WhatsApp") */
const kitMapaDe = (s, cidade) => s.mapa || (s.encontro && !/whats|combinad|confirm|após|apos|hotel|hospedagem|aeroporto|airport|desembarque|navio|instru/i.test(s.encontro) ? mapLink(s.encontro + (kitCidadeEm(s.encontro) ? '' : ', ' + (cidade || 'Dubai'))) : '');
/* o valor na moeda do serviço (US$ nos tours da planilha); o kit do servidor não traz a moeda: vem do passeio com o mesmo nome */
function kitMoeda(s, d) {
  if (s && s.moeda) return s.moeda;
  if (d && d.moeda) return d.moeda;
  const x = s && (Tours.all() || []).find(t => kitPt(t.name) === s.nome || (s.nome || '').indexOf(kitPt(t.name) + ' – ') === 0);
  return (x && x.moeda) || '';
}
const kitValor = (v, m) => m && typeof valorTour === 'function' ? valorTour({ moeda: m }, v) : eur(v);

/* um bloco de texto do voucher: "- item" vira lista, "Sub-título:" fica em negrito, TÍTULO vira cabeçalho */
function kitFmt(txt) {
  let html = '', lista = false;
  const fecha = () => { if (lista) { html += '</ul>'; lista = false; } };
  for (const raw of String(txt || '').split('\n')) {
    const t = raw.trim();
    if (!t) { fecha(); continue; }
    const item = t.match(/^[-•·☐☑]\s*(.*)$/);
    if (item) { if (!lista) { html += '<ul class="kt-levar">'; lista = true; } html += `<li${/^☑/.test(t) ? ' class="kt-marcado"' : ''}>${esc(/^[☐☑]/.test(t) ? t : item[1])}</li>`; continue; }
    fecha();
    if (t.length < 70 && t === t.toUpperCase() && /[A-ZÀ-Ú]/.test(t)) html += `<h4>${esc(t)}</h4>`;
    else if (/:$/.test(t) && t.length < 80) html += `<p class="kt-sub">${esc(t)}</p>`;
    else html += `<p>${esc(t)}</p>`;
  }
  fecha(); return html;
}

/* ---------- o documento (o mesmo no painel, na página do cliente e no PDF) ---------- */
function kitDocHtml(d) {
  const ic = { mapa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>' };
  const sv = d.servicos || [], neg = d.negocio || guiaNegocio();
  const moedas = [...new Set(sv.map(s => kitMoeda(s, d)))], mT = moedas.length === 1 ? moedas[0] : null;
  const comValores = !sv.some(s => s.soDia) && mT !== null;
  const pagoT = sv.reduce((s, x) => s + (+x.pago || 0), 0), faltaT = sv.reduce((s, x) => s + (+x.restante || 0), 0);
  const lista = (a) => Array.isArray(a) ? a : [];
  const pagamento = (s) => {
    const pago = +s.pago || 0, falta = +s.restante || 0, m = kitMoeda(s, d), eur = (v) => kitValor(v, m);
    if (!(pago > 0) && !(falta > 0)) return '';
    const cel = [];
    if (pago > 0 && !s.soDia) cel.push(`<div><small>Pago</small><b>${esc(eur(pago))}</b></div>`);
    if (falta > 0) {
      const sub = s.noDia ? 'no dia, em dinheiro, a quem faz o serviço'
        : s.diaValor ? `${eur(falta - s.diaValor)} de sinal${s.vence && s.vence < s.data ? ' até ' + kitData(s.vence, { weekday: undefined }) : ''} · ${eur(s.diaValor)} no dia`
        : s.vence ? 'até ' + kitData(s.vence, { weekday: undefined }) : '';
      cel.push(`<div class="resta"><small>${s.noDia ? 'Pagar no dia' : 'Falta pagar'}</small><b>${esc(eur(falta))}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`);
    } else cel.push('<div><small>Situação</small><b>Tudo pago ✓</b></div>');
    return `<div class="kt-pg kt-bl">${cel.join('')}</div>${s.pagarUrl ? `<a class="kt-cta kt-pagar kt-tela" href="${esc(s.pagarUrl)}" target="_blank" rel="noopener">Pagar ${esc(eur(s.pagarValor || falta))} pelo link seguro</a>` : ''}`;
  };
  const servico = (s, k) => {
    const mapa = kitMapaDe(s), trf = s.tipo === 'transfer';
    return `<section class="kt-sv kt-bl" id="kt-sv-${k}">
      <div class="kt-svTopo${s.foto ? '' : ' sem'}">${s.foto ? `<img src="${esc(s.foto)}" alt="" loading="lazy">` : ''}<div class="kt-dia"><small>${esc(kitCap(kitData(s.data, { weekday: 'short', day: undefined, month: undefined })).replace('.', ''))}</small><b>${esc(String(s.data || '').slice(8, 10))}</b><small>${esc(new Date(s.data + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''))}</small></div></div>
      <div class="kt-svCorpo">
        <div class="kt-cab"><p class="kt-eyebrow">${trf ? 'Transfer' : 'Passeio'}</p><div class="kt-cod"><small>Código</small><b>${esc(s.code)}</b></div></div>
        <h2>${esc(s.nome)}</h2>${s.resumo ? `<p class="kt-res">${esc(s.resumo)}</p>` : ''}
        <div class="kt-grade">
          ${(() => { const cel = [`<small>Quando</small><b>${esc(kitCap(kitData(s.data)))}</b>${s.hora ? `<span>às ${esc(s.hora)}${s.duracao && !/conforme/i.test(s.duracao) ? ' · ' + esc(s.duracao) : ''}</span>` : ''}`,
              `<small>Pessoas</small><b>${esc(s.pessoas)} ${+s.pessoas > 1 ? 'pessoas' : 'pessoa'}</b>${s.veiculo ? `<span>${esc(s.veiculo)}</span>` : ''}${s.guia ? `<span>${trf ? 'Motorista' : 'Guia'}: ${esc(s.guia)}</span>` : ''}`];
            if (s.voo) cel.push(`<small>Voo / trem</small><b>${esc(s.voo)}</b>`);
            if (s.origem) cel.push(`<small>Buscar em</small><b>${esc(s.origem)}</b>`);
            if (s.destino) cel.push(`<small>Levar para</small><b>${esc(s.destino)}</b>`);
            /* número ímpar de quadros: o último ocupa a linha inteira (sem buraco ao lado) */
            return cel.map((c, i) => `<div${cel.length % 2 && i === cel.length - 1 ? ' class="kt-lg"' : ''}>${c}</div>`).join(''); })()}
          <div class="kt-lg"><small>${trf ? 'Onde encontrar o motorista' : 'Ponto de encontro'}</small><b>${esc(s.encontro || 'Confirmamos pelo WhatsApp')}</b>${s.encontroObs ? `<span>${esc(s.encontroObs)}</span>` : ''}${s.hotel ? `<span>Hospedagem: ${esc(s.hotel)}</span>` : ''}
            ${mapa ? `<a class="kt-lk" href="${esc(mapa)}" target="_blank" rel="noopener">${ic.mapa}Abrir no mapa</a>` : ''}</div>
        </div>
        ${s.obs ? `<div class="kt-bl kt-obs"><h3>Observações</h3>${kitFmt(s.obs)}</div>` : ''}
        ${lista(s.paradas).length ? `<div class="kt-bl"><h3>O programa</h3><ol class="kt-par">${s.paradas.map(p => `<li><b>${esc(p.n)}</b>${p.d ? `<span>${esc(p.d)}</span>` : ''}</li>`).join('')}</ol></div>` : ''}
        ${lista(s.inclui).length || lista(s.naoInclui).length ? `<div class="kt-duas kt-bl">${lista(s.inclui).length ? `<div><h3>Incluso</h3><ul class="kt-ok">${s.inclui.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${lista(s.naoInclui).length ? `<div><h3>Não incluso</h3><ul class="kt-no">${s.naoInclui.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div>` : ''}
        ${lista(s.levar).length ? `<div class="kt-bl"><h3>Para o dia</h3><ul class="kt-levar">${s.levar.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        ${lista(s.links).length ? `<div class="kt-bl"><h3>Vouchers e documentos</h3><div class="kt-acs">${s.links.map(l => `<a class="kt-lk" href="${esc(l.url)}" target="_blank" rel="noopener">📎 ${esc(l.nome)}</a>`).join('')}</div></div>` : ''}
        ${pagamento(s)}
        <div class="kt-acs kt-tela"><a class="kt-lk" href="${esc(kitGoogle(s, d))}" target="_blank" rel="noopener">${ic.cal}Pôr no Google Agenda</a></div>
        ${s.cancel ? `<p class="kt-fino">${esc(s.cancel)}</p>` : ''}
      </div></section>`;
  };
  const logo = (typeof GUIA_CFG !== 'undefined' && (GUIA_CFG.logoHorizontal || GUIA_CFG.logo)) || '';
  return `<article class="ktDoc">
    <header class="kt-topo kt-bl">${logo ? `<img class="kt-logo" src="${esc(logo)}" alt="${esc(neg)}">` : ''}
      <p class="kt-eyebrow">Sua viagem com a ${esc(neg)}</p>
      <h1>${esc(d.nome || 'Sua viagem')}</h1>
      <p class="kt-per">${esc(d.periodo || '')} · ${sv.length} ${sv.length > 1 ? 'serviços' : 'serviço'}</p>
      <div class="kt-acsTopo kt-tela">${d.whats ? `<a class="kt-cta" href="${esc(waLink('Olá! Sobre a minha viagem…', d.whats))}" target="_blank" rel="noopener">${typeof ICONE_WA !== 'undefined' ? ICONE_WA : ''}WhatsApp</a>` : ''}<button type="button" class="kt-bt" data-kt-ics>Pôr tudo na minha agenda</button></div>
    </header>
    ${sv.length > 1 ? `<nav class="kt-lista kt-bl" aria-label="Os serviços da viagem">${sv.map((s, k) => `<a href="#kt-sv-${k}" data-kt-ir="${k}"><span class="kt-ld">${esc(String(s.data).slice(8, 10))}/${esc(String(s.data).slice(5, 7))}</span><b>${esc(s.nome)}</b><span>${esc(s.hora || '')}</span></a>`).join('')}</nav>` : ''}
    ${(() => {
      /* o total da viagem: sempre no "só o total"; no "cada serviço", quando há mais de um */
      const tt = d.soTotal && d.totais ? d.totais : sv.length > 1 && comValores ? { total: sv.reduce((a, x) => a + (+x.total || 0), 0), pago: pagoT, falta: faltaT, moeda: mT } : null;
      if (!tt || !(+tt.total > 0 || +tt.pago > 0 || +tt.falta > 0)) return '';
      const v = (n) => esc(kitValor(n, tt.moeda || mT));
      const cel = [+tt.total > 0 ? `<div><small>Total da viagem</small><b>${v(tt.total)}</b></div>` : '', +tt.pago > 0 ? `<div><small>Pago</small><b>${v(tt.pago)}</b></div>` : '',
        +tt.falta > 0 ? `<div class="resta"><small>Falta pagar</small><b>${v(tt.falta)}</b></div>` : '<div><small>Situação</small><b>Tudo pago ✓</b></div>'].filter(Boolean);
      return `<div class="kt-pg kt-tot kt-bl${cel.length === 3 ? ' tres' : ''}">${cel.join('')}</div>`;
    })()}
    ${sv.map(servico).join('')}
    ${lista(d.blocos).length ? `<section class="kt-box kt-info kt-bl"><h3 class="kt-infoT">Informações importantes</h3>${d.blocos.map(b => `<div class="kt-blk kt-bl">${b.titulo ? `<h4>${esc(b.titulo)}</h4>` : ''}${kitFmt(b.texto)}</div>`).join('')}</section>` : ''}
    ${d.roteiro ? `<section class="kt-box kt-bl"><h3>O seu roteiro personalizado</h3><a class="kt-cta" href="${esc(d.roteiro)}" target="_blank" rel="noopener">Abrir o roteiro</a></section>` : ''}
    ${lista(d.dicas).length ? `<section class="kt-box kt-bl"><h3>Dicas para a viagem</h3><ul class="kt-levar">${d.dicas.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    ${lista(d.parceiros).length ? `<section class="kt-box kt-bl"><h3>Descontos para você</h3><p class="kt-fino">Com esta viagem você tem desconto nestes lugares.</p>${d.parceiros.map(p => `<div class="kt-parc">${+p.desconto ? `<i>${esc((+p.desconto).toLocaleString('pt-BR', { maximumFractionDigits: 1 }))}%</i>` : '<i>★</i>'}<div><b>${esc(p.nome)}</b>${p.cat || p.como ? `<small>${esc([p.cat, p.como].filter(Boolean).join(' · '))}</small>` : ''}</div></div>`).join('')}</section>` : ''}
    ${lista(d.brindes).length ? `<section class="kt-box kt-bl"><h3>Presentes</h3>${d.brindes.map(b => `<a class="kt-lk" href="${esc(b.url)}" target="_blank" rel="noopener">📎 ${esc(b.titulo)}</a>`).join('')}</section>` : ''}
    <footer class="kt-pe kt-bl"><div class="kt-qr" data-kt-qr></div>
      <div><b>Guarde este link no celular</b><span>Tudo da sua viagem num lugar só. Se algo mudar, você vê aqui.</span>
        <span class="kt-cont">${d.whats ? `WhatsApp: +${esc(d.whats)}` : ''}${d.email ? ` · ${esc(d.email)}` : ''}${d.insta ? ` · @${esc(d.insta)}` : ''}</span></div></footer>
  </article>`;
}
function kitLiga(raiz, d, url) {
  if (!raiz) return;
  const b = raiz.querySelector('[data-kt-ics]'); if (b) b.onclick = () => { kitBaixaIcs(d); toast('Agenda baixada: abra o arquivo para pôr tudo no celular'); };
  raiz.querySelectorAll('[data-kt-ir]').forEach(a => a.onclick = (e) => { e.preventDefault(); const el = raiz.querySelector('#kt-sv-' + a.dataset.ktIr); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  const q = raiz.querySelector('[data-kt-qr]'); if (q && url && typeof qrSvg === 'function') q.innerHTML = qrSvg(url, { tamanho: 110, alt: 'QR code do kit da viagem' }) || '';
}

/* ---------- a página do cliente ---------- */
function kitPaginaCliente(d, url) {
  kitCss();
  paginaPublica('Sua viagem · ' + (d.nome || d.negocio || guiaNegocio()), kitDocHtml(d), { rodape: 'Guarde este link no celular. Qualquer dúvida, fale com a gente no WhatsApp.', waTexto: 'Olá! Sobre a minha viagem…' });
  kitLiga(document.getElementById('pubPrint'), d, url || location.href);
}
/* o curto: lê o kit no banco pelo código */
ROTAS_EXTRA['k'] = async (partes) => {
  const tok = String((partes || [])[0] || '').replace(/[^A-Za-z0-9]/g, '');
  if (!tok) return paginaPublicaErro();
  app.innerHTML = '<main class="wrap"><p class="why center" style="margin-top:40px">Abrindo a sua viagem…</p></main>';
  const { ok, d } = await lerLinkPublico(tok);
  if (!ok) return paginaPublicaErro('A conexão falhou ao abrir a sua viagem. Confira a internet e toque em "Tentar de novo".', true);
  if (!d || !d.servicos) return paginaPublicaErro('Este link de viagem não existe mais. Peça um novo pelo WhatsApp.');
  try { kitPaginaCliente(d, location.href); } catch (e) { paginaPublicaErro('Não consegui montar a sua viagem agora. Toque em "Tentar de novo".', true); }
};
/* o comprido: o kit veio dentro do link (também o do e-mail do servidor) */
ROTAS_EXTRA['kt'] = (partes) => abrePublico(partes, (d) => kitPaginaCliente(d, location.href));

/* ---------- a tela do painel: #/adm/kit/<chave> ---------- */
async function admKit(chave) {
  kitCss();
  /* abriu direto aqui (sem passar por outra aba): a sincronia por linha liga do mesmo jeito (os códigos dos kits moram nela) */
  if (typeof itLigar === 'function') itLigar(() => { if (typeof redesenhaSuave === 'function') redesenhaSuave(); else if (!(typeof isBusyEditing === 'function' && isBusyEditing())) route(); });
  const d = await kitDados(chave);
  if (!d) { toast('Esse cliente ainda não tem reserva confirmada'); go(Kit._volta || '/adm/clients'); return; }
  const bs = kitReservas(chave), c = bs[0].clienteId && typeof Cadastro !== 'undefined' ? Cadastro.get(bs[0].clienteId) : null;
  const fone = kitDig(bs.map(b => b.whats).find(w => kitDig(w).length >= 8) || (c && c.whats) || '');
  document.body.classList.add('em-adm');
  document.title = 'Kit da viagem - ' + (d.nome || 'cliente');
  const voltar = Kit._volta ? '#' + Kit._volta : (bs[0].clienteId ? '#/adm/clients/' + encodeURIComponent('c:' + bs[0].clienteId) : '#/adm/clients/' + encodeURIComponent(chave));
  /* onde o cliente fica: o que ela escreveu, ou o que o app descobriu (o placeholder mostra) */
  const aj = kitAjuste(chave), cidAuto = kitBaseAuto(d.servicos) || baseNome() || 'Dubai';
  const hotelAuto = kitHotel(bs) || kitHotelFicha(c);
  app.innerHTML = `<div class="ktTela">
    <div class="doc-barra ktBarra"><a class="mini" href="${esc(voltar)}">← voltar</a>
      <span class="ktAcs"><button class="mini" id="ktCopia">Copiar link</button><button class="mini" id="ktZap">Mandar no WhatsApp</button><button class="mini" id="ktMail">Mandar por e-mail</button><button class="cta sm" id="ktPdf">Gerar PDF</button></span></div>
    <p class="ktEstado" id="ktEstado">${kitEstadoTxt(chave)}</p>
    ${(() => { const so = kitSoTotal(chave), e = kitAjuste(chave).email;
      return `<section class="card ktEd ktVal"><h3>Valores na reserva</h3>
      <label class="optin"><input type="radio" name="ktVal" value="cada" ${so ? '' : 'checked'}><span><b>Cada serviço com o seu valor</b><small>e o total da viagem no topo</small></span></label>
      <label class="optin"><input type="radio" name="ktVal" value="total" ${so ? 'checked' : ''}><span><b>Só o total da viagem</b><small>o cliente não vê o valor de cada passeio (no link, no PDF e no e-mail)</small></span></label>
      ${e && e.em ? `<p class="why">✉️ Reserva mandada por e-mail para ${esc(e.para || '')} em ${esc(new Date(e.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}.</p>` : ''}</section>`; })()}
    <section class="card ktEd ktOnde"><h3>Onde o cliente fica</h3>
      <p class="why">Sai no título do kit e em "Sua base em…". Em branco, o app descobre pelo hotel e pelo ponto de encontro: agora está <b>${esc(d.base || cidAuto)}</b>${!String(aj.hotel || '').trim() && hotelAuto ? `, hotel <b>${esc(hotelAuto)}</b>` : ''}.</p>
      <div class="frow"><label class="fld">Cidade<input id="ktBase" list="ktBaseL" maxlength="40" autocomplete="off" value="${esc(aj.base || '')}" placeholder="${esc(cidAuto)}"></label>
        <label class="fld">Hotel<input id="ktHotel" maxlength="120" autocomplete="off" value="${esc(aj.hotel || '')}" placeholder="${esc(hotelAuto || 'nome do hotel (opcional)')}"></label></div>
      <datalist id="ktBaseL">${KIT_CIDADES.map(([n]) => `<option value="${esc(n)}">`).join('')}</datalist>
      <div class="ktEdAcs"><button class="cta sm" id="ktOndeOk">Salvar</button></div></section>
    <div id="ktPrint">${kitDocHtml(d)}</div>
    <section class="card ktEd"><h3>Dicas para a viagem</h3><p class="why">Vão em todo kit. Uma por linha.</p>
      <textarea id="ktDicasTx" rows="7">${esc(kitDicas().join('\n'))}</textarea>
      <div class="ktEdAcs"><button class="cta sm" id="ktDicasOk">Salvar as dicas</button><button class="mini" id="ktDicasPadrao">Voltar às dicas padrão</button></div></section>
    <section class="card ktEd"><h3>Descontos para o cliente <small class="why">(opcional)</small></h3><p class="why">Lojas, restaurantes… onde o cliente da viagem tem desconto. Uma linha por lugar: <b>Nome | 10 | como usar</b>. Vazio = a seção não aparece.</p>
      <textarea id="ktParcTx" rows="4" placeholder="Café da Marina | 10 | mostrar este kit no caixa">${esc(kitParcTexto())}</textarea>
      <div class="ktEdAcs"><button class="cta sm" id="ktParcOk">Salvar os descontos</button></div></section>
    <p class="why ktNota">Os textos de pagamento, suporte, transfer e passeios vêm da aba Voucher (o que você muda lá vale aqui). O guia ou motorista escalado aparece em cada serviço.</p>
  </div>`;
  kitLiga(document.getElementById('ktPrint'), d, Kit.urlConhecida(chave) || kitBase());
  if (typeof pdfLiga === 'function') pdfLiga($('#ktPdf'), () => $('#ktPrint'), () => document.title);
  const pega = async (b) => { b.disabled = true; try { const url = await Kit.link(chave); const e = $('#ktEstado'); if (e) e.textContent = kitEstadoTxt(chave); kitLiga(document.getElementById('ktPrint'), d, url); return url; } finally { b.disabled = false; } };
  $('#ktCopia').onclick = async (e) => { try { const url = await pega(e.target); try { await navigator.clipboard.writeText(url); toast('Link copiado'); } catch (x) { prompt('Copie o link:', url); } } catch (x) { toast(x.message); } };
  $('#ktZap').onclick = async (e) => { try { const url = await pega(e.target); const msg = await Kit.mensagem(chave, url);
    waParaQuem({ titulo: 'Mandar o kit no WhatsApp', msg, cliente: { nome: d.nome, whats: fone } }); } catch (x) { toast(x.message); } };
  document.querySelectorAll('[name="ktVal"]').forEach(r => r.onchange = () => {
    const so = r.value === 'total', T = kitTokens(); (T[chave] = T[chave] || {}).soTotal = so;
    DB.settings.kitSoTotal = so; save(); Kit.agendar(chave);
    toast(so ? 'Agora vai só o total da viagem' : 'Agora vai o valor de cada serviço'); admKit(chave);
  });
  $('#ktMail').onclick = () => {
    const mail = (bs.map(b => String(b.email || '').trim()).find(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) || (c && c.email) || '';
    const n = d.servicos.length, so = kitSoTotal(chave);
    const j = opJanela('Mandar a reserva por e-mail', `<p class="why">Vai <b>um e-mail só</b> com ${n > 1 ? `os ${n} serviços` : 'o serviço'} da viagem, ${so ? 'só o total' : 'o valor de cada serviço e o total'} e o botão "Abrir a minha viagem" (vouchers e tudo). E-mail enviado não volta.</p>
      <label class="fld">Para<input id="ktMailPara" type="email" autocomplete="off" value="${esc(mail)}" placeholder="cliente@email.com"></label>
      <div class="btnrow"><button type="button" class="cta sm" id="ktMailOk">Mandar o e-mail</button></div>`);
    const inp = j.querySelector('#ktMailPara'); if (!mail) inp.focus();
    j.querySelector('#ktMailOk').onclick = async (e) => {
      const para = inp.value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(para)) { toast('Confira o e-mail'); inp.focus(); return; }
      e.target.disabled = true; e.target.textContent = 'Mandando…';
      try { await Kit.mandarEmail(chave, para); j.close(); toast('✉️ Reserva da viagem mandada para ' + para); admKit(chave); }
      catch (x) { e.target.disabled = false; e.target.textContent = 'Mandar o e-mail'; toast(x.message); }
    };
  };
  $('#ktDicasOk').onclick = () => { DB.settings.kitDicas = $('#ktDicasTx').value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 14); save(); Kit.agendar(chave); toast('Dicas salvas'); admKit(chave); };
  $('#ktDicasPadrao').onclick = () => { delete DB.settings.kitDicas; save(); Kit.agendar(chave); toast('Dicas padrão de volta'); admKit(chave); };
  $('#ktOndeOk').onclick = () => {
    const base = $('#ktBase').value.trim().slice(0, 40), hotel = $('#ktHotel').value.trim().slice(0, 120), T = kitTokens();
    if (!T[chave] && !base && !hotel) return toast('Nada para salvar');
    const t = T[chave] = T[chave] || {};
    if (base) t.base = base; else delete t.base;
    if (hotel) t.hotel = hotel; else delete t.hotel;
    save(); Kit.agendar(chave);
    toast(base ? 'Salvo · kit em ' + base : 'Salvo'); admKit(chave);
  };
  $('#ktParcOk').onclick = () => { DB.settings.kitParceiros = kitParcLe($('#ktParcTx').value); save(); Kit.agendar(chave); toast('Descontos salvos'); admKit(chave); };
  /* abriu o kit: republica (se já tem o curto), para o link do cliente estar igual ao que ela vê */
  if (Kit.curto(chave)) kitPublica(chave, d);
}
function kitEstadoTxt(chave) {
  return Kit.curto(chave) ? '✓ Link curto e sempre atualizado: o cliente vê as mudanças no mesmo link.'
    : kitPodeNuvem() ? 'O link curto nasce quando você mandar ou copiar.'
    : Kit.semTabela ? 'Link comprido: falta ligar a tabela do kit no Supabase (LIGAR-KIT-YALLA.sql). Funciona, mas não se atualiza sozinho.'
    : 'Link comprido (sem login ou sem nuvem): funciona, mas não se atualiza sozinho.';
}

/* ---------- os botões "Kit da viagem" ---------- */
function kitBotao(chave, cls) { return `<button type="button" class="${esc(cls || 'mini')}" data-kit="${esc(chave)}">Kit da viagem</button>`; }
function ktInjeta() {
  try {
    /* ao lado de cada "Voucher" (cartão do serviço, pipeline, ficha) */
    document.querySelectorAll('#stage a.mini[href^="#/adm/voucher/"]').forEach(v => {
      if (v.nextElementSibling && v.nextElementSibling.hasAttribute('data-kit')) return;
      const id = decodeURIComponent(v.getAttribute('href').split('/').pop()); const b = Bookings.get(id); if (!kitVale(b)) return;
      v.insertAdjacentHTML('afterend', kitBotao(kitChaveDe(b), v.className));
    });
    /* no documento do voucher */
    const m = location.hash.match(/^#\/adm\/voucher\/([^/?]+)/), barra = document.querySelector('#app > .doc-barra');
    if (m && barra && !barra.querySelector('[data-kit]')) { const b = Bookings.get(decodeURIComponent(m[1])); if (kitVale(b)) { const v = barra.querySelector('#docVolta'); (v || barra.firstChild).insertAdjacentHTML('afterend', kitBotao(kitChaveDe(b), 'mini strong')); } }
    /* na ficha do cliente */
    const f = location.hash.match(/^#\/adm\/clients\/([^/?]+)/), ac = document.querySelector('#stage .fc-top .tacts');
    if (f && ac && !ac.querySelector('[data-kit]') && typeof cadastroDaRota === 'function') {
      const arg = decodeURIComponent(f[1]), c = cadastroDaRota(arg);
      const bs = DB.bookings.filter(b => kitVale(b) && (c ? b.clienteId === c.id : kitChaveDe(b) === arg)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
      const alvo = bs.find(b => b.date >= addDays(isoToday(), -1)) || bs[bs.length - 1];
      if (alvo) ac.insertAdjacentHTML('beforeend', kitBotao(kitChaveDe(alvo), 'mini strong'));
    }
    document.querySelectorAll('[data-kit]').forEach(bt => { if (bt._kt) return; bt._kt = true; bt.onclick = (e) => { e.preventDefault(); e.stopPropagation(); Kit.abrir(bt.dataset.kit); }; });
  } catch (e) { console.warn('kit', e); }
}
if (typeof MutationObserver === 'function' && typeof app !== 'undefined' && app) new MutationObserver(() => setTimeout(ktInjeta, 0)).observe(app, { childList: true, subtree: true });

/* ---------- reserva mudou → o kit que o cliente já tem se atualiza ---------- */
/* toda mudança de reserva passa por cloudPushBooking/cloudUpdateBooking (painel, assistente, pagamento, escala) */
for (const nome of ['cloudPushBooking', 'cloudUpdateBooking']) {
  if (typeof window[nome] !== 'function') continue;
  const orig = window[nome];
  const emb = function (b) {
    try { if (b) Kit.agendarReserva(b); } catch (e) {}
    /* a marca provisória do "Avisar cliente" (enquanto o kit sobe) não vai para o banco: o gatilho do e-mail só pode ver a de verdade */
    if (b && b.clienteConfirmado && b.clienteConfirmado.publicandoKit) { const c = Object.assign({}, b); delete c.clienteConfirmado; const a = [...arguments]; a[0] = c; return orig.apply(this, a); }
    return orig.apply(this, arguments);
  };
  Object.assign(emb, orig);   /* cloudUpdateBooking._t (as novas tentativas) mora na própria função */
  window[nome] = emb;
}

/* "Avisar cliente": o e-mail de confirmação leva o link do kit. O gatilho do banco dispara quando a
   reserva é marcada — então o kit é publicado ANTES (no máximo 5 s), com o código já no banco. */
if (typeof Bookings !== 'undefined' && typeof Bookings.confirmarCliente === 'function') {
  const _conf = Bookings.confirmarCliente.bind(Bookings);
  Bookings.confirmarCliente = function (id) {
    const b = Bookings.get(id); if (!b || b.clienteConfirmado) return null;
    if (!kitPodeNuvem()) return _conf(id);
    if (kitPorCliente()) {
      const chave = kitChaveDe(b);
      b.clienteConfirmado = { em: new Date().toISOString(), viagem: chave };
      try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) {}
      if (typeof cloudUpdateBooking === 'function') cloudUpdateBooking(b);
      Kit.emailJunto(chave, String(b.email || '').trim(), [b.id]);
      return b;
    }
    b.clienteConfirmado = { em: new Date().toISOString(), publicandoKit: true };   /* a tela já mostra "avisado" */
    Promise.race([Kit.publicarJa(kitChaveDe(b)), new Promise(r => setTimeout(r, 5000))]).catch(() => {})
      .finally(() => { delete b.clienteConfirmado; _conf(id); });
    return b;
  };
}

/* ---------- os Ajustes que o servidor lê (públicos) ---------- */
/* kitVersao: o e-mail do servidor (função avisos) só leva o link #/kt/ em app que sabe abrir o kit.
   avisarClientes: nascia false sem ninguém escolher; liga UMA vez (ela desliga em Ajustes → Avisos;
   a escolha salva vale no servidor). config.js avisosEmail: false desliga esta virada. */
function kitAjustes(s) {
  if (!s) return s;
  if (+s.kitVersao !== 1) s.kitVersao = 1;
  if (!(typeof APP_CONFIG !== 'undefined' && APP_CONFIG.avisosEmail === false) && !s.avisoClientesV1) { s.avisarClientes = true; s.avisoClientesV1 = true; }
  /* reserva por cliente (13/11/2026): liga UMA vez; o servidor lê nos Ajustes públicos */
  if (!s.reservaPorClienteV1) { s.reservaPorCliente = true; s.reservaPorClienteV1 = true; }
  return s;
}
if (typeof DB !== 'undefined' && DB && DB.settings) {
  const antes = JSON.stringify([DB.settings.kitVersao, DB.settings.avisarClientes, DB.settings.avisoClientesV1, DB.settings.reservaPorCliente]);
  kitAjustes(DB.settings);
  if (JSON.stringify([DB.settings.kitVersao, DB.settings.avisarClientes, DB.settings.avisoClientesV1, DB.settings.reservaPorCliente]) !== antes) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) {}
    /* a dona logada: os Ajustes sobem já (o servidor precisa saber antes da próxima reserva lançada no painel) */
    if (typeof isLoggedIn === 'function' && isLoggedIn() && typeof save === 'function') setTimeout(() => { try { save(); } catch (e) {} }, 4000);
  }
}
/* a nuvem traz os Ajustes de volta a cada leitura (cloud.js chama fillSettings): o kit continua valendo */
if (typeof fillSettings === 'function') { const _fill = fillSettings; fillSettings = function (s) { return kitAjustes(_fill(s)); }; }

/* ---------- o assistente: kit_viagem (só lê: o link e a mensagem pronta) ---------- */
function kitAchaCliente(q) {
  const s = String(q || '').trim(); if (!s) return { erro: 'de qual cliente? (nome, WhatsApp ou código da reserva)' };
  const N = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const vivas = DB.bookings.filter(kitVale);
  let l = vivas.filter(b => N(b.code) === N(s));
  if (!l.length) { const dig = s.replace(/\D/g, ''); if (dig.length >= 6 && /^[\d\s()+-]+$/.test(s)) l = vivas.filter(b => kitDig(b.whats).endsWith(dig.slice(-8))); }
  if (!l.length) l = vivas.filter(b => N(b.name).includes(N(s)) || N(b.email) === N(s));
  if (!l.length) return { erro: 'não achei reserva confirmada desse cliente' };
  const chaves = [...new Set(l.map(kitChaveDe))];
  if (chaves.length > 1 && new Set(l.map(b => b.clienteId || kitChaveDe(b))).size > 1) return { erro: 'mais de um cliente com esse nome — diga qual: ' + [...new Set(l.map(b => b.name))].slice(0, 8).join(', ') };
  const fut = l.filter(b => b.date >= addDays(isoToday(), -1)).sort((a, b) => a.date.localeCompare(b.date));
  return { chave: kitChaveDe(fut[0] || l[l.length - 1]) };
}
if (typeof IA_FERRAMENTAS !== 'undefined' && Array.isArray(IA_FERRAMENTAS)) {
  IA_FERRAMENTAS.push({ name: 'kit_viagem', description: 'O KIT DA VIAGEM de um cliente: UM link com todos os serviços dele (códigos, horários, ponto de encontro com mapa, guia/motorista, voo e trajeto do transfer, programa, pagamento na moeda certa, os textos do voucher e as dicas de Dubai) + a mensagem pronta para ela mandar no WhatsApp. Só lê (não grava nada). Use quando ela pedir "o kit", "o link da viagem", "manda tudo pro cliente".', input_schema: { type: 'object', properties: { cliente: { type: 'string', description: 'nome, WhatsApp ou código da reserva' } }, required: ['cliente'] } });
  if (typeof IA_LEITURA !== 'undefined') IA_LEITURA.add('kit_viagem');
  const kitFerramenta = async (i) => {
    const r = kitAchaCliente(i && i.cliente); if (r.erro) return { erro: r.erro };
    const d = await kitDados(r.chave); if (!d) return { erro: 'esse cliente ainda não tem reserva confirmada' };
    const url = await Kit.link(r.chave);
    return { cliente: d.nome, servicos: d.servicos.map(s => `${s.code} ${s.data} ${s.hora} ${s.nome}`), link: url, curto: /#\/k\//.test(url),
      mensagem_pronta: await Kit.mensagem(r.chave, url), abrir: '#/adm/kit/' + encodeURIComponent(r.chave),
      regra: 'mostre a ela o link e a mensagem pronta; quem manda é ela (no WhatsApp). Não diga que mandou.' };
  };
  if (typeof ING_LER !== 'undefined') ING_LER.kit_viagem = kitFerramenta;
  else if (typeof iaLeitura === 'function') { const _l = iaLeitura; iaLeitura = function (nome, i) { return nome === 'kit_viagem' ? kitFerramenta(i || {}) : _l(nome, i); }; }
}

/* ---------- ligar no app (aba escondida do painel) ---------- */
const _viewAdmKit = viewAdm;
viewAdm = function (tab, arg) { if (tab === 'kit') return admKit(arg ? decodeURIComponent(arg) : ''); return _viewAdmKit(tab, arg); };
/* abriu direto num link do cliente: o app.js já desenhou a capa; agora a página certa */
if (typeof pubRotaDe === 'function' && pubRotaDe()) route();
else if (/^#\/adm\/kit\//.test(location.hash)) route();

function kitCss() {
  if (document.getElementById('ktCss')) return;
  const s = document.createElement('style'); s.id = 'ktCss';
  /* a marca dela (brand kit): preto #0B0B0B · dourado #D4AF37 · champagne #F3E0A2 · marfim #F5F5F3 · bronze #8A6D1E
     para o dourado em texto sobre claro · Playfair no nome do cliente, Montserrat no resto */
  s.textContent = `
  .ktTela{padding:16px;background:var(--paper);min-height:100vh}
  .ktBarra{position:static;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;max-width:794px;margin:0 auto 12px}
  .ktAcs{display:flex;gap:8px;flex-wrap:wrap}
  .ktEstado,.ktNota{max-width:794px;margin:0 auto 12px;font-size:13.5px;color:var(--ink-2)}
  .ktEd{max-width:794px;margin:16px auto}.ktEd textarea{width:100%;box-sizing:border-box;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink)}
  .ktEdAcs{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
  .ktDoc{--kt-n:#0B0B0B;--kt-a:#D4AF37;--kt-c:#F5F5F3;--kt-t:#141414;--kt-t2:#4A4A4A;--kt-l:#E4DDCF;--kt-o:#8A6D1E;max-width:794px;margin:0 auto;background:var(--kt-c);color:var(--kt-t);border-radius:18px;overflow:hidden;box-shadow:0 18px 50px -30px rgba(0,0,0,.4);font:15px/1.5 Montserrat,system-ui,sans-serif}
  .ktDoc h1,.ktDoc h2,.ktDoc h3,.ktDoc h4{font-family:Montserrat,system-ui,sans-serif;color:var(--kt-n);margin:0}
  .kt-topo{background:var(--kt-n);color:var(--kt-c);padding:26px 28px 24px;position:relative;border-bottom:2px solid var(--kt-a)}
  .kt-topo h1{color:#fff;font:600 32px/1.15 "Playfair Display",Georgia,serif;margin:6px 0 4px;overflow-wrap:anywhere}
  .kt-logo{display:block;height:24px;width:auto;max-width:100%;margin:0 0 16px}
  .kt-eyebrow{margin:0;font:700 11px/1.3 var(--f-ui,system-ui);letter-spacing:.16em;text-transform:uppercase;color:var(--kt-a)}
  .kt-svCorpo .kt-eyebrow{color:var(--kt-o)}
  .kt-per{margin:0;opacity:.9}
  .kt-acsTopo{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;clear:both}
  .kt-cta{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 18px;border-radius:999px;background:var(--kt-a);color:#0B0B0B;font-weight:700;text-decoration:none;border:0;cursor:pointer;font-size:14.5px}
  .kt-svCorpo .kt-pagar{background:#0B0B0B;color:#F3E0A2;margin:4px 0 2px}
  .kt-cta svg{width:18px;height:18px}
  .kt-bt{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid rgba(251,248,243,.45);background:transparent;color:var(--kt-c);font:600 14px/1 var(--f-ui,system-ui);cursor:pointer}
  .kt-lista{display:grid;margin:18px 22px 4px;border:1px solid var(--kt-l);border-radius:14px;overflow:hidden;background:#fff}
  .kt-lista a{display:grid;grid-template-columns:58px 1fr auto;gap:10px;align-items:center;padding:11px 14px;border-top:1px solid var(--kt-l);color:var(--kt-t);text-decoration:none}
  .kt-lista a:first-child{border-top:0}
  .kt-lista b{overflow-wrap:anywhere}
  .kt-ld{font:700 13px/1 var(--f-mono,ui-monospace);color:var(--kt-n)}
  .kt-lista span:last-child{color:var(--kt-t2);font-size:13px}
  .kt-sv{margin:18px 22px;background:#fff;border:1px solid var(--kt-l);border-radius:16px;overflow:hidden}
  .kt-svTopo{position:relative;min-height:12px}
  .kt-svTopo img{display:block;width:100%;height:170px;object-fit:cover}
  .kt-dia{position:absolute;left:14px;bottom:-22px;width:60px;padding:6px 0;border-radius:12px;background:var(--kt-n);color:#fff;text-align:center;line-height:1.05;box-shadow:0 6px 16px -8px rgba(0,0,0,.5)}
  .kt-svTopo.sem .kt-dia{position:static;margin:14px 0 0 14px}
  .kt-dia b{display:block;font:700 22px/1 var(--f-display,system-ui);color:var(--kt-a)}
  .kt-dia small{display:block;font-size:10px;letter-spacing:.12em;text-transform:uppercase;opacity:.9}
  .kt-svCorpo{padding:30px 20px 18px}
  .kt-svTopo.sem + .kt-svCorpo{padding-top:14px}
  .kt-cab{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
  .kt-cod{flex:none;text-align:center;padding:6px 12px;border:1.5px dashed var(--kt-n);border-radius:12px;background:var(--kt-c);line-height:1.1;margin-top:-8px}
  .kt-cod small{display:block;font:700 9.5px/1.2 var(--f-ui,system-ui);letter-spacing:.14em;text-transform:uppercase;color:var(--kt-t2)}
  .kt-cod b{display:block;font:800 17px/1.2 var(--f-mono,ui-monospace);color:var(--kt-n);letter-spacing:.04em}
  .kt-svCorpo h2{font-size:21px;line-height:1.25;margin:4px 0 2px;overflow-wrap:anywhere}
  .kt-res{margin:0 0 6px;color:var(--kt-t2)}
  .kt-grade{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}
  .kt-grade > div{background:var(--kt-c);border-radius:12px;padding:10px 12px;min-width:0}
  .kt-grade .kt-lg{grid-column:1/-1}
  .kt-grade small,.kt-pg small{display:block;font:700 10.5px/1.2 var(--f-ui,system-ui);letter-spacing:.12em;text-transform:uppercase;color:var(--kt-t2)}
  .kt-grade b{display:block;color:var(--kt-n);margin-top:2px;overflow-wrap:anywhere}
  .kt-grade span{display:block;color:var(--kt-t2);font-size:13.5px;overflow-wrap:anywhere}
  .kt-lk{display:inline-flex;align-items:center;gap:6px;margin-top:6px;color:var(--kt-n);font-weight:700;font-size:14px;text-decoration:underline;text-underline-offset:3px}
  .kt-lk svg{width:16px;height:16px}
  .kt-sv h3,.kt-box h3{font-size:15px;margin:14px 0 6px}
  .kt-par{margin:0;padding-left:22px}.kt-par li{margin:5px 0}.kt-par li b{display:block;color:var(--kt-n)}.kt-par li span{color:var(--kt-t2);font-size:13.5px}
  .kt-duas{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .kt-ok,.kt-no,.kt-levar{margin:0;padding:0;list-style:none}
  .kt-ok li,.kt-no li,.kt-levar li{position:relative;padding:3px 0 3px 22px;font-size:14px}
  .kt-ok li::before{content:"✓";position:absolute;left:2px;color:#2E6B4F;font-weight:800}
  .kt-no li::before{content:"–";position:absolute;left:4px;color:#a3053f;font-weight:800}
  .kt-levar li::before{content:"";position:absolute;left:6px;top:11px;width:7px;height:7px;border-radius:50%;background:var(--kt-a)}
  .kt-levar li.kt-marcado{font-weight:700}
  .kt-pg{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0 8px}
  .kt-pg.tres{grid-template-columns:repeat(3,1fr)}
  @media (max-width:420px){.kt-pg.tres{grid-template-columns:1fr 1fr}.kt-pg.tres > div:first-child{grid-column:1/-1}}
  .ktVal .optin{margin:6px 0}
  .kt-pg > div{border-radius:12px;padding:10px 12px;background:#E3EDE6}
  .kt-pg > div.resta{background:#F7EFD6}
  .kt-pg b{display:block;font:700 19px/1.2 var(--f-display,system-ui);color:var(--kt-n)}
  .kt-pg span{display:block;font-size:12.5px;color:var(--kt-t2)}
  .kt-tot{margin:14px 22px 0}
  .kt-acs{margin-top:8px}
  .kt-fino{margin:10px 0 0;font-size:12.5px;color:var(--kt-t2)}
  .kt-box{margin:18px 22px;padding:16px 18px;background:#fff;border:1px solid var(--kt-l);border-radius:16px}
  .kt-box > .kt-lk{display:flex}
  .kt-info .kt-infoT{margin:0 0 4px;font-size:17px}
  .kt-blk{padding:10px 0;border-top:1px solid var(--kt-l)}
  .kt-blk:first-of-type{border-top:0}
  .kt-blk h4{font-size:13px;letter-spacing:.08em;margin:8px 0 4px}
  .kt-blk p{margin:4px 0;font-size:14px}
  .kt-blk .kt-sub{font-weight:700;color:var(--kt-n);margin-top:8px}
  .kt-parc{display:flex;gap:12px;align-items:center;padding:8px 0;border-top:1px solid var(--kt-l)}
  .kt-parc:first-of-type{border-top:0}
  .kt-parc i{font-style:normal;min-width:54px;text-align:center;padding:6px 8px;border-radius:10px;background:var(--kt-n);color:var(--kt-a);font-weight:800}
  .kt-parc small{display:block;color:var(--kt-t2)}
  .kt-pe{display:flex;gap:16px;align-items:center;margin:18px 0 0;padding:18px 22px;background:var(--kt-n);color:var(--kt-c);border-top:2px solid var(--kt-a)}
  .kt-pe b{display:block;color:#fff}.kt-pe span{display:block;font-size:13px;opacity:.9;overflow-wrap:anywhere}
  .kt-qr{flex:none;width:110px;min-height:10px;background:#fff;border-radius:10px;padding:6px}
  .kt-qr:empty{display:none}
  .kt-qr svg{display:block;width:100%;height:auto}
  .kt-cont{margin-top:6px}
  @media(max-width:620px){.ktTela{padding:10px}.kt-topo{padding:22px 18px 18px}.kt-topo h1{font-size:26px}.kt-logo{height:20px}
    .kt-sv,.kt-box{margin:14px 10px}.kt-lista,.kt-tot{margin-left:10px;margin-right:10px}.kt-grade,.kt-duas{grid-template-columns:1fr}.kt-svCorpo{padding:28px 14px 14px}.kt-pe{flex-direction:column;align-items:flex-start}}
  @media print{.kt-tela{display:none!important}}`;
  document.head.appendChild(s);
}
