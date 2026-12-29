import 'server-only';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { findRegion } from '../shared/regions.mjs';
import { AppError } from './errors.mjs';

export const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const invalid = () => new AppError('UPSTREAM_INVALID_RESPONSE');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' ? value.trim() : '';
const privateField = key => /^(?:servicekey|molit_api_key|api_?key|authorization|access_?token|secret)$/i.test(key.split(':').at(-1).replace(/^@/, ''));

// item의 이름·순서·빈 값·반복 필드·속성·중첩 경로를 보존합니다.
function itemFields(xml) {
  const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, parseTagValue: false, parseAttributeValue: false, trimValues: false, cdataPropName: '#cdata', entityDecoder: { decode: decodeEntities, reset() {}, setXmlVersion() {}, setExternalEntities() {}, addInputEntities() { throw invalid(); } } });
  const children = (nodes, name) => nodes.flatMap(node => Object.entries(node).filter(([key]) => key !== ':@' && key.split(':').at(-1) === name).map(([, value]) => value));
  const root = children(parser.parse(xml), 'response')[0] || [];
  const body = children(root, 'body')[0] || [];
  const items = children(body, 'items')[0] || [];
  const content = nodes => nodes.map(node => node['#text'] ?? (node['#cdata'] ? content(node['#cdata']) : '')).join('');
  function flatten(nodes, prefix = '', attributes = {}, hidden = false) {
    const fields = [];
    const add = (key, value, name) => fields.push({ key, value: hidden || privateField(name) ? '[인증정보 숨김]' : String(value) });
    for (const [name, value] of Object.entries(attributes)) add(`${prefix ? `${prefix}/` : ''}@${name.slice(2)}`, value, name.slice(2));
    for (const node of nodes) for (const [name, value] of Object.entries(node)) {
      if (name === ':@' || name.startsWith('#') || name.startsWith('?')) continue;
      const key = prefix ? `${prefix}/${name}` : name;
      const nested = value.some(child => Object.keys(child).some(name => !name.startsWith('#') && name !== ':@'));
      const raw = content(value);
      add(key, nested && !raw.trim() ? '' : raw, name);
      fields.push(...flatten(nested ? value : [], key, node[':@'], hidden || privateField(name)));
    }
    return fields;
  }
  return items.flatMap(node => Object.entries(node).filter(([key]) => key !== ':@' && key.split(':').at(-1) === 'item').map(([, value]) => flatten(value, '', node[':@'])));
}

// XML의 다섯 엔티티와 숫자 문자 참조만 한 번 해석합니다. CDATA는 파서가 그대로 유지합니다.
function decodeEntities(value) {
  return value.replace(/&([^;]*);/g, (_, entity) => {
    if (Object.hasOwn(XML_ENTITIES, entity)) return XML_ENTITIES[entity];
    if (!/^#(?:x[0-9a-f]+|[0-9]+)$/i.test(entity)) throw invalid();
    const code = entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    if (!(code === 9 || code === 10 || code === 13 || (code >= 0x20 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff))) throw invalid();
    return String.fromCodePoint(code);
  });
}

function readXml(xml) {
  if (typeof xml !== 'string') throw invalid();
  if (!xml.trim()) throw new AppError('UPSTREAM_EMPTY_RESPONSE');
  if (Buffer.byteLength(xml, 'utf8') > MAX_RESPONSE_BYTES || /<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) throw invalid();
  try {
    if (XMLValidator.validate(xml) !== true) throw invalid();
    const parser = new XMLParser({
      ignoreAttributes: true, removeNSPrefix: true, parseTagValue: false, trimValues: true,
      entityDecoder: {
        decode: decodeEntities, reset() {}, setXmlVersion() {}, setExternalEntities() {},
        addInputEntities() { throw invalid(); },
      },
    });
    const document = parser.parse(xml);
    const roots = Object.keys(document).filter(name => !name.startsWith('?'));
    if (roots.length !== 1 || !['response', 'OpenAPI_ServiceResponse'].includes(roots[0])) throw invalid();
    return document;
  } catch { throw invalid(); }
}

function upstreamError(code, message = '') {
  const normalized = /^\d+$/.test(code) ? Number(code) : -1;
  const label = message.toUpperCase();
  if ([10, 11].includes(normalized) || /INVALID_REQUEST_PARAMETER|NO_MANDATORY_REQUEST_PARAMETERS|INVALID_PARAMETER/.test(label)) return new AppError('UPSTREAM_PARAMETER_ERROR');
  if (normalized === 22 || /LIMITED_NUMBER_OF_SERVICE_REQUESTS|LIMIT.*REQUEST|RATE_LIMIT/.test(label)) return new AppError('UPSTREAM_LIMIT_REACHED');
  if ([20, 21, 30, 31, 32].includes(normalized) || /SERVICE_KEY_IS_NOT_REGISTERED|SERVICE_ACCESS_DENIED|DEADLINE_HAS_EXPIRED|UNREGISTERED_IP|AUTHENTICATION_FAILED/.test(label)) return new AppError('UPSTREAM_AUTH_FAILED');
  return new AppError('UPSTREAM_FAILED');
}

function integer(value, { min = 0 } = {}) {
  const raw = text(value);
  if (!/^\d+$/.test(raw)) throw invalid();
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < min) throw invalid();
  return number;
}
function optionalInteger(value, year = false) {
  const raw = text(value);
  if (!(year ? /^\d{4}$/ : /^-?\d+$/).test(raw)) return null;
  const number = Number(raw);
  return Number.isSafeInteger(number) && (!year || number > 0) ? number : null;
}
function date(year, month, day) {
  if (!/^\d{4}$/.test(year) || !/^\d{1,2}$/.test(month) || !/^\d{1,2}$/.test(day) || Number(year) < 1000) return '';
  const formatted = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const timestamp = Date.parse(`${formatted}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === formatted ? formatted : '';
}
function normalizeItem(item, regionCode, index) {
  if (!object(item)) return null;
  const get = name => text(item[name]);
  const amount = get('dealAmount'), areaText = get('excluUseAr');
  if (!/^(?:\d+|[1-9]\d{0,2}(?:,\d{3})+)$/.test(amount) || !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(areaText)) return null;
  const price = Number(amount.replaceAll(',', '')), area = Number(areaText);
  const contractDate = date(get('dealYear'), get('dealMonth'), get('dealDay'));
  const name = get('aptNm');
  if (!name || !contractDate || !Number.isSafeInteger(price) || price <= 0 || !Number.isFinite(area) || area <= 0) return null;
  const dong = get('umdNm'), jibun = get('jibun');
  const rawCancelDate = get('cdealDay');
  const parts = rawCancelDate.match(/^(\d{4})[-.]?(\d{2})[-.]?(\d{2})$/);
  return {
    id: `${regionCode}-${contractDate}-${index}-${name}-${get('floor')}-${price}`,
    aptId: `${regionCode}-${get('aptSeq') || `${dong}-${jibun}-${name}`}`,
    regionCode, region: findRegion(regionCode)?.name || `지역 ${regionCode}`,
    name, dong, jibun, price, area, date: contractDate,
    floor: optionalInteger(item.floor), buildYear: optionalInteger(item.buildYear, true),
    tradeType: get('dealingGbn') || '미공개',
    cancelled: get('cdealType').toUpperCase() === 'O' || Boolean(rawCancelDate),
    cancelDate: parts ? date(parts[1], parts[2], parts[3]) : '',
  };
}

/** 정규화 거래와 상세 표시용 item 필드를 보존합니다. rawCount는 제외 전 원본 행 수입니다. */
export function parseTrades(xml, regionCode) {
  if (!/^\d{5}$/.test(regionCode)) throw new AppError('INVALID_QUERY');
  const document = readXml(xml);
  const gateway = document.OpenAPI_ServiceResponse;
  if (gateway !== undefined) {
    if (!object(gateway)) throw invalid();
    const header = object(gateway.cmmMsgHeader) ? gateway.cmmMsgHeader : gateway;
    throw upstreamError(text(header.returnReasonCode), `${text(header.returnAuthMsg)} ${text(header.errMsg)}`);
  }
  const response = document.response;
  if (!object(response) || !object(response.header)) throw invalid();
  const code = text(response.header.resultCode);
  if (!code) throw invalid();
  if (!/^(?:0+|0*3)$/.test(code)) throw upstreamError(code, text(response.header.resultMsg));
  const noData = Number(code) === 3;
  if (noData && response.body === undefined) return { total: 0, rawCount: 0, trades: [] };
  const body = response.body;
  if (!object(body)) throw invalid();
  const total = integer(body.totalCount);
  let items = [];
  if (body.items !== undefined && body.items !== '') {
    if (!object(body.items)) throw invalid();
    if (body.items.item !== undefined) items = Array.isArray(body.items.item) ? body.items.item : [body.items.item];
    else if (Object.keys(body.items).length) throw invalid();
  }
  if (noData && (total !== 0 || items.length)) throw invalid();
  if (items.some(item => object(item) && text(item.sggCd) && text(item.sggCd) !== regionCode)) throw new AppError('UPSTREAM_INCOMPLETE');
  const metadata = {};
  if (body.pageNo !== undefined) metadata.pageNo = integer(body.pageNo, { min: 1 });
  if (body.numOfRows !== undefined) metadata.numOfRows = integer(body.numOfRows, { min: 1 });
  let originals;
  try { originals = itemFields(xml); } catch { throw invalid(); }
  if (originals.length !== items.length) throw invalid();
  return { total, rawCount: items.length, trades: items.map((item, index) => {
    const trade = normalizeItem(item, regionCode, index);
    return trade ? { ...trade, xmlFields: originals[index] } : null;
  }).filter(Boolean), ...metadata };
}
