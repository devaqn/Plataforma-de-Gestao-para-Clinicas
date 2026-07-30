/**
 * Aritmética de "dia calendário" em um timezone IANA (ex: America/Sao_Paulo),
 * usando só Intl — sem dependência nova (date-fns-tz/luxon).
 *
 * Existe porque `new Date(); setHours(0,0,0,0)` usa o horário LOCAL DO
 * SERVIDOR, não o da clínica. Um servidor rodando em UTC (comum em nuvem)
 * calcularia o "hoje" do dashboard errado em até algumas horas perto da
 * meia-noite no horário da clínica.
 *
 * Limitação conhecida: o offset é avaliado no instante da meia-noite
 * "ingênua" (antes de aplicar o offset), não no instante final já
 * corrigido. Isso é exato para timezones de offset fixo (ex: o Brasil, que
 * não tem mais horário de verão desde 2019) e correto na prática para os
 * demais — só o dia exato de uma transição de DST poderia, em teoria,
 * ficar com a virada de dia deslocada em 1h. Aceitável para o caso de uso
 * (cálculo de "hoje" do dashboard).
 */

function zonedYMD(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .formatToParts(date)
    .reduce((acc, p) => {
      if (p.type !== 'literal') acc[p.type] = p.value;
      return acc;
    }, {});
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

/** Offset (minutos) do timezone em relação ao UTC no instante `date`. */
function timezoneOffsetMinutes(timeZone, date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
    .formatToParts(date)
    .reduce((acc, p) => {
      if (p.type !== 'literal') acc[p.type] = p.value;
      return acc;
    }, {});
  const asUTC = Date.UTC(
    Number(parts.year), Number(parts.month) - 1, Number(parts.day),
    Number(parts.hour), Number(parts.minute), Number(parts.second)
  );
  return Math.round((asUTC - date.getTime()) / 60000);
}

/** Início (00:00:00) do dia { year, month, day } no timezone, como Date UTC. */
function startOfZonedDay({ year, month, day }, timeZone) {
  // Date.UTC normaliza overflow corretamente (ex: day=32 vira dia 1 do mês
  // seguinte) — é assim que somamos "1 dia" sem ambiguidade de DST.
  const naiveMidnightUTC = Date.UTC(year, month - 1, day);
  const offsetMin = timezoneOffsetMinutes(timeZone, new Date(naiveMidnightUTC));
  return new Date(naiveMidnightUTC - offsetMin * 60000);
}

/**
 * [início, fim) do dia calendário de `date` no timezone informado.
 * `fim` é o início do dia seguinte (intervalo meio-aberto, pronto para
 * usar em `datetime: { gte: start, lt: end }`).
 */
function dayRangeInZone(date, timeZone) {
  const ymd = zonedYMD(date, timeZone);
  const start = startOfZonedDay(ymd, timeZone);
  const end = startOfZonedDay({ ...ymd, day: ymd.day + 1 }, timeZone);
  return { start, end };
}

/** Data calendário "YYYY-MM-DD" de `date` no timezone informado. */
function zonedDateString(date, timeZone) {
  const { year, month, day } = zonedYMD(date, timeZone);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

module.exports = { dayRangeInZone, zonedDateString, timezoneOffsetMinutes };
