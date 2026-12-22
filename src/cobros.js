// Las cantidades se guardan en centavos. La propina se asigna primero al efectivo.
function portions(m) {
  return m.method === 'Combinado'
    ? m.parts
    : methods.map((k) => (m.method === k ? m.amount + (m.tip || 0) : 0));
}
function perMethod(m, k, includeTip) {
  if (!['Anticipo', 'Cobro', 'Devolución'].includes(m.type)) return 0;
  const parts = portions(m).slice();
  if (!includeTip) {
    let tip = m.tip || 0;
    for (let i = 0; i < parts.length && tip > 0; i++) {
      let sub = Math.min(parts[i], tip);
      parts[i] -= sub;
      tip -= sub;
    }
  }
  return parts[methods.indexOf(k)];
}
function paymentDetail(m) {
  return (
    methods
      .map((k, i) => (portions(m)[i] ? k + ' ' + money(portions(m)[i]) : ''))
      .filter(Boolean)
      .join(' · ') || m.method
  );
}
function paymentBox() {
  return (
    dropdown('Método', 'method', opts([...methods, 'Combinado'])) +
    '<div class="pair" id="split-pay" hidden>' +
    amount('Tarjeta', 'by-card', 0) +
    amount('Transferencia', 'by-bank', 0) +
    '</div><div id="cash-part">' +
    field('Efectivo recibido · vacío para pago exacto', 'tender', 'number', '', 'min="0" step="0.01"') +
    '</div>'
  );
}
function amounts() {
  const total = cents(val('pay')) + cents(val('tip')),
    way = val('method'),
    mixed = way === 'Combinado';
  const card = mixed ? cents(val('by-card')) : way === 'Tarjeta' ? total : 0;
  const bank = mixed ? cents(val('by-bank')) : way === 'Transferencia' ? total : 0;
  const cash = total - card - bank;
  const received = cash && val('tender') ? cents(val('tender')) : cash;
  return { parts: [cash, card, bank], change: received - cash, received };
}
function showBill(a) {
  const { parts, change } = amounts(),
    mixed = val('method') === 'Combinado';
  $id('split-pay').hidden = !mixed;
  $id('cash-part').hidden = parts[0] <= 0;
  $id('bill').textContent =
    'Efectivo a cobrar ' +
    money(parts[0]) +
    ' · ' +
    (change < 0 ? 'Falta ' + money(-change) : 'Cambio ' + money(change)) +
    ' · Saldo posterior ' +
    money(due(a) - cents(val('pay')) - cents(val('discount')));
}
const denoms = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05];
function countNotes() {
  return (
    '<details><summary>Arqueo por denominación</summary><div class="pair">' +
    denoms
      .map((d, i) =>
        field(money(cents(d)), 'bill-' + i, 'number', '', 'min="0" step="1" oninput="countTotal()"'),
      )
      .join('') +
    '</div></details><p id="diff"></p>'
  );
}
function denominations() {
  return denoms.map((d, i) => [d, +val('bill-' + i)]);
}
function countTotal() {
  setVal('cash-value', sum(denominations(), (x) => cents(x[0]) * x[1]) / 100);
  showDifference();
}
function showDifference() {
  const diff = cents(val('cash-value')) - drawer().cash;
  $id('diff').textContent =
    diff === 0 ? 'Cuadra el efectivo' : diff > 0 ? 'Sobrante ' + money(diff) : 'Faltante ' + money(-diff);
}
function shifts() {
  const openings = appState.ledger
    .filter((m) => m.type === 'Apertura')
    .sort((a, b) => b.seq - a.seq || b.date.localeCompare(a.date));
  return panel(
    'Historial de turnos',
    openings
      .map((m) => {
        const close = appState.ledger.find((x) => x.shift === m.shift && x.type === 'Cierre');
        return row(
          esc(m.date + ' · Fondo ' + money(m.amount)) +
            '<br><small>' +
            esc(
              close
                ? 'Cierre ' +
                    close.date +
                    ' · Contado ' +
                    money(close.counted) +
                    ' · Diferencia ' +
                    money(close.counted - close.expected)
                : 'Abierto',
            ) +
            '</small>',
          button('Ver corte', "viewShift('" + m.id + "')"),
        );
      })
      .join(''),
  );
}
function viewShift(id) {
  const start = byId('ledger', id),
    ms = appState.ledger.filter((m) => m.shift === start.shift),
    close = ms.find((x) => x.type === 'Cierre');
  const detail =
    methods.map((k) => row(k, money(sum(ms, (m) => perMethod(m, k, true))))).join('') +
    (close
      ? row('Efectivo esperado', money(close.expected)) +
        row('Efectivo contado', money(close.counted)) +
        row('Diferencia', money(close.counted - close.expected)) +
        (close.notesCount || [])
          .filter((x) => x.count)
          .map((x) => row(money(cents(x.value)), esc(x.count) + ' piezas'))
          .join('')
      : '') +
    movesHtml(ms);
  popup(
    'Turno del ' + start.date,
    '<div id="cut-print">' +
      detail +
      '</div>' +
      button('Imprimir / PDF', "printDoc($id('cut-print').innerHTML)"),
  );
}
async function excelReport() {
  const [from, to] = page === 'home' ? range() : [val('cash-day'), val('cash-day')];
  const within = (x) => x.date >= from && x.date <= to;
  const cell = (v) => ({ type: typeof v === 'number' ? Number : String, value: v ?? '' });
  const sheet = (head, rows) => [
    head.map((h) => ({ ...cell(h), fontWeight: 'bold', backgroundColor: '#723A50', color: '#FFFFFF' })),
    ...rows.map((r) => r.map(cell)),
  ];
  const ms = appState.ledger.filter(within);
  const visits = sheet(
    ['Folio', 'Fecha', 'Inicio', 'Fin', 'Cliente', 'Especialista', 'Servicios', 'Estado', 'Pagado MXN', 'Saldo MXN'],
    appState.appointments
      .filter(within).sort(chronological)
      .map((a) => [
        folio(a),
        a.date,
        a.time, endOf(a),
        a.client_name,
        staff(a.specialist_id),
        description(a),
        statuses[a.status]?.[0] || '',
        paid(a) / 100,
        occupies(a) && due(a) != null ? due(a) / 100 : '',
      ]),
  );
  const ledger = sheet(
    [
      'Movimiento',
      'Fecha',
      'Concepto',
      'Método',
      'Importe MXN',
      'Propina MXN',
      ...methods,
      'Descuento',
      'Diferencia',
      'Turno',
      'Cita',
    ],
    ms.map((m) => [
      m.seq || m.id,
      m.date,
      m.type,
      m.method,
      m.amount / 100,
      (m.tip || 0) / 100,
      ...portions(m).map((n) => n / 100),
      (m.discount || 0) / 100,
      m.type === 'Cierre' ? (m.counted - m.expected) / 100 : '',
      m.shift,
      m.appointment || '',
    ]),
  );
  const report = sheet(
    ['Desde', 'Hasta', 'Ingresos netos', 'Gastos', 'Propinas', 'Diferencias'],
    [
      [
        from,
        to,
        sum(ms, revenue) / 100,
        -sum(ms, (m) => (m.type === 'Gasto' ? m.amount : 0)) / 100,
        sum(ms, (m) => m.tip || 0) / 100,
        sum(ms, (m) => (m.type === 'Cierre' ? m.counted - m.expected : 0)) / 100,
      ],
    ],
  );
  const sheets = [report, ledger, visits];
  await window.writeExcel(sheets, {
    sheets: ['Resumen', 'Movimientos', 'Citas'],
    columns: sheets.map((s) => s[0].map(() => ({ width: 22 }))),
    fileName: 'Lerch-' + from + '-' + to + '.xlsx',
  });
}
function savePDF() {
  printDoc('<h3>Corte · ' + range().join(' a ') + '</h3>' + $id('summary').innerHTML);
}
function ticketHeader() {
  return `<div class="ticket-head"><span class="ln-logo"></span><h2>${esc(pref.name)}</h2><p>${esc(pref.address)} · ${esc(pref.phone)}</p></div>`;
}
